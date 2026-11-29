"use client";

/**
 * 【変更】frontend/src/store/AppStore.tsx
 * 画面全体で共有する状態。すべて本物の Laravel API（/api/v1。設計書 5.1）につないである（モックなし）。
 * - 認証: A-01 登録・A-02 ログイン・A-03 ログアウト・A-04 起動時のログイン確認。
 * - 週の記録: R-01 週の取得（キャッシュあり）・R-02 行動・R-03 サマリー・R-04 目標と所感・R-07 週の確定・
 *   R-08 行動のある日・R-09 労いメッセージ。選択肢は R-05 取得・P-02 削除（追加は R-02 の保存でサーバーが学習する）。
 * - 設定・診察メモ・アクティベーション: S-01・S-02・A-06・A-05。
 * - 書き込みは「まず画面に反映（楽観的更新）→ 順番に API へ送る」。失敗したら、スナックバーでやさしく知らせ、
 *   サーバーの正しい状態を取り直して画面を戻す（Q-97）。確定済みの週（409）はスナックバーで受け止める。
 *   401（ログインの期限切れ）は未ログインに戻して W-01 へ誘導する。
 * - 今日の日付は、端末の時計から日本時間（Asia/Tokyo）で出す。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ActivityPreset, DaySummary, Encouragement, Segment, UserData, UserResponse, WeekData, WeekResponse } from "@/types/api";
import { ApiError, apiFetch } from "@/lib/api";
import { weekStartOf } from "@/lib/date";
import type { WeekStartSettings } from "@/lib/weekStart";
import { sleepHoursOf, sortSegments } from "@/lib/time";
import { emptyWeek, todayInJapan } from "@/lib/weekData";

/** 確定済みの週を編集しようとしたとき（API の 409）のスナックバーの文言。 */
export const LOCKED_WEEK_MESSAGE = "この週は確定済みのため編集できません";

export type SnackKind = "success" | "error" | "info";
export interface Snack {
  id: number;
  message: string;
  kind: SnackKind;
  /** 「元に戻す」のボタンを付けるか（付けるときは、表示時間を 5〜6 秒に延ばす） */
  undoable?: boolean;
}

/** 元に戻すための、変更前のスナップショット（フロントのメモリだけ。DB に履歴は作らない。Q-115）。 */
type UndoEntry =
  | { id: number; kind: "segments"; date: string; before: Segment[] }
  | { id: number; kind: "summary"; date: string; before: Partial<DaySummary>; at: number };

/** 元に戻せる件数の上限、連続入力を 1 つにまとめる間隔（ミリ秒）、「元に戻す」付きスナックバーの表示時間。 */
const UNDO_LIMIT = 5;
const UNDO_MERGE_MS = 1500;
const UNDO_SNACK_MS = 5500;

interface AppStore {
  /** 起動時のログイン状態の確認（A-04）が終わったか（終わるまで画面は「確認中…」を出す） */
  ready: boolean;
  user: UserData | null;
  /** 利用者がログアウトした直後か（W-01 に「ログアウトしました。」を出すため。ログイン・登録の成功で戻す） */
  loggedOut: boolean;
  /** 日本時間の今日（YYYY-MM-DD） */
  today: string;
  /** 行動の選択肢（R-05。睡眠が先頭、残りは利用回数の多い順） */
  presets: ActivityPreset[];
  snack: Snack | null;

  /** ログイン（A-02）。失敗は ApiError（422 認証失敗・429 ロック・403 ログイン済み・status 0 通信失敗）で投げる */
  login: (email: string, password: string) => Promise<void>;
  /** 登録（A-01）。失敗は ApiError（422 は errors に項目ごとのエラー）で投げる */
  register: (input: { name: string; email: string; password: string; password_confirmation: string }) => Promise<void>;
  /** ログアウト（A-03）。サーバー側のセッションが切れていても、画面は未ログインにする */
  logout: () => Promise<void>;
  /** 週のキャッシュ。日付を含む週を返す（まだ取得していない週は、空の書式） */
  getWeek: (date: string) => WeekData;
  /** その日を含む週を、すでに取得しているか */
  hasWeek: (date: string) => boolean;
  /** 週の取得（R-01）。キャッシュを更新して返す。失敗は ApiError */
  loadWeek: (date: string) => Promise<WeekData>;
  /**
   * 1日の行動の置き換え（R-02）。確定済みの週には書き込まず、スナックバーで知らせて false を返す
   * （画面全体は切り替えない）。画面にはすぐ反映し、API への保存は順番に行う。下の saveSummary・saveNotes も同じ。
   */
  saveSegments: (date: string, segments: Segment[], record?: boolean) => boolean;
  /** サマリーの一部更新（R-03）。record を false にすると、元に戻す履歴に積まない（取り消しの実行時） */
  saveSummary: (date: string, patch: Partial<DaySummary>, record?: boolean) => boolean;
  /** 週の目標・所感の保存（R-04） */
  saveNotes: (startDate: string, notes: { weekly_goal?: string | null; weekly_reflection?: string | null }) => boolean;
  /** 確定済みの週を触ろうとしたときの通知（スナックバー。エラー扱いで、閉じるまで残す） */
  notifyLocked: () => void;
  /**
   * 週の確定（R-07。所感も一緒に送る）→ 労いメッセージ（R-09）。
   * 労いの文を返す（確定に失敗したとき、労いが取れなかったときは null。失敗はスナックバーで知らせる）。
   */
  confirmWeek: (startDate: string, notes: { weekly_goal: string | null; weekly_reflection: string }, onConfirmed?: () => void) => Promise<string | null>;
  /**
   * 週の確定の解除（R-10）。解除すると再び編集できる（目標・所感は残る）。成功なら true。
   * 失敗（確定していない 409・開始曜日の変更履歴との整合性 422 など）はスナックバーで知らせ、サーバーの状態に取り直す。
   */
  unconfirmWeek: (startDate: string) => Promise<boolean>;
  /** 診察メモの保存（A-06。F-12）。空は null で送る。成功なら true（失敗はスナックバー） */
  saveDoctorMemo: (memo: string) => Promise<boolean>;
  /** 指定の月（YYYY-MM）の、行動が1件以上ある日の一覧（R-08。F-13 のコピー元の候補） */
  fetchRecordedDays: (month: string) => Promise<string[]>;
  /** 別の日の行動をその日へ置き換えてコピー（コピー元を R-01 で取得し、R-02 で保存する。F-13）。成功なら true */
  copyActivities: (fromDate: string, toDate: string) => Promise<boolean>;
  /** 行動の選択肢の削除（P-02） */
  deletePreset: (id: string) => void;
  /** アクティベーション（A-05）。成功すると利用者情報を更新する。失敗は ApiError（422 コード違い・429 試行過多） */
  activate: (code: string) => Promise<void>;
  /** 利用者情報（A-04）を取り直す。ほかの端末でアクティベーションした結果などを、開いたままの画面へ反映する。失敗しても何もしない */
  refreshUser: () => Promise<void>;
  /** 週開始曜日の設定の取得（S-02）。失敗は ApiError */
  fetchWeekStartSettings: () => Promise<WeekStartSettings>;
  /** 週開始曜日の保存（S-01）。選んだ日付を送る。成功すると利用者情報（A-04）も更新する。失敗は ApiError */
  saveWeekStart: (date: string) => Promise<void>;
  /** スナックバー。undoable を true にすると、「元に戻す」のボタンを付けて 5〜6 秒出す */
  notify: (message: string, kind?: SnackKind, undoable?: boolean) => void;
  /** 「保存しました」。元に戻せる保存の直後なら、「元に戻す」のボタンを付ける */
  notifySaved: () => void;
  dismissSnack: () => void;
  /** 直前の保存を元に戻す（履歴から 1 つ取り出し、R-02 / R-03 で保存し直す）。確定済みの週では何もしない */
  undo: () => void;
  /** 元に戻した回数。入力中の下書きを持つ部品が、この値を key に入れて、保存済みの値から作り直す */
  undoRev: number;
  /** 元に戻せるか（履歴があり、その日の週が確定済みでない） */
  canUndo: boolean;
  /** 履歴を空にする（表示する日・週を切り替えたとき、ログアウトのとき） */
  clearUndo: () => void;
}

const Ctx = createContext<AppStore | null>(null);

/** 画面から状態を使う。 */
export function useAppStore(): AppStore {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppStoreProvider の中で使ってください");
  return v;
}

/** 英字を大文字にそろえる（行動内容の保存の取り決め）。 */
function normalizeContent(s: string): string {
  return s.replace(/[a-z]+/g, (m) => m.toUpperCase());
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserData | null>(null);
  const [loggedOut, setLoggedOut] = useState(false);
  // 今日は、端末の時計で決まる値なので、サーバーでの事前描画の間は仮の値にして、ブラウザで開いたらすぐ入れ替える
  // （画面は ready になるまで「確認中…」なので、仮の値は見えない）
  const [today, setToday] = useState("2000-01-01");
  // 週のキャッシュ（週の開始日 → 週）と、日付 → 週の開始日の対応（週の途中で開始曜日が変わった週にも対応する）
  const [weeks, setWeeks] = useState<Record<string, WeekData>>({});
  const [dayIndex, setDayIndex] = useState<Record<string, string>>({});
  const [presets, setPresets] = useState<ActivityPreset[]>([]);
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snackSeq = useRef(0);
  // 元に戻す履歴（最大 5 件）。いちばん新しい履歴の日付は、ボタンの有効・無効の表示に使う
  const undoStack = useRef<UndoEntry[]>([]);
  const undoSeq = useRef(0);
  const [undoRev, setUndoRev] = useState(0);
  const [undoTopDate, setUndoTopDate] = useState<string | null>(null);
  const weeksRef = useRef(weeks);
  const dayIndexRef = useRef(dayIndex);
  useEffect(() => {
    weeksRef.current = weeks;
    dayIndexRef.current = dayIndex;
  }, [weeks, dayIndex]);
  const weekStartDay = user?.week_start_day ?? 1;

  // 日付をまたいだら、今日を更新する（開いたままの画面でも、日本時間で日付が変わる）
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setToday(todayInJapan());
    const t = setInterval(() => setToday(todayInJapan()), 60_000);
    return () => clearInterval(t);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const dismissSnack = useCallback(() => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack(null);
  }, []);

  const notify = useCallback((message: string, kind: SnackKind = "success", undoable = false) => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    snackSeq.current += 1;
    setSnack({ id: snackSeq.current, message, kind, undoable: undoable && kind !== "error" });
    // 成功は3秒（元に戻せるときは 5〜6 秒）で消える。エラーは「閉じる」を押すまで残す
    if (kind !== "error") snackTimer.current = setTimeout(() => setSnack(null), undoable ? UNDO_SNACK_MS : 3000);
  }, []);

  const notifyLocked = useCallback(() => notify(LOCKED_WEEK_MESSAGE, "error"), [notify]);

  /** 失敗したときの共通の後始末。401 は未ログインに戻し、その他は文言を返す（画面側でスナックバーに出す）。 */
  const interpretError = useCallback((e: unknown, fallback: string): { message: string; status: number } => {
    if (e instanceof ApiError) {
      if (e.status === 401) setUser(null);
      // 5xx と通信失敗は、API の文言ではなく、画面ごとのやさしい文言
      return { message: e.status >= 500 || e.status === 0 ? `${fallback}${e.status === 0 ? e.message : ""}` : e.message, status: e.status };
    }
    return { message: fallback, status: 500 };
  }, []);

  // ---- 週の取得（R-01） ----

  const inflight = useRef(new Map<string, Promise<WeekData>>());
  /** 保存の順番待ちの数（0 でないあいだは、古いサーバーの値で楽観的な表示を上書きしない） */
  const pending = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const storeWeek = useCallback((w: WeekData) => {
    setWeeks((prev) => ({ ...prev, [w.start_date]: w }));
    setDayIndex((prev) => {
      const next = { ...prev };
      w.days.forEach((d) => { next[d.date] = w.start_date; });
      return next;
    });
  }, []);

  const loadWeekRaw = useCallback(
    (date: string, force: boolean): Promise<WeekData> => {
      const hit = inflight.current.get(date);
      if (hit) return hit;
      const p = apiFetch<WeekResponse>(`/api/v1/weeks/${date}`)
        .then((r) => {
          if (force || pending.current === 0) storeWeek(r.data);
          return r.data;
        })
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) setUser(null);
          throw e;
        })
        .finally(() => inflight.current.delete(date));
      inflight.current.set(date, p);
      return p;
    },
    [storeWeek],
  );

  const loadWeek = useCallback((date: string) => loadWeekRaw(date, false), [loadWeekRaw]);

  const startOf = useCallback(
    (date: string): string => dayIndexRef.current[date] ?? weekStartOf(date, weekStartDay),
    [weekStartDay],
  );

  const getWeek = useCallback(
    (date: string): WeekData => {
      const start = dayIndex[date] ?? weekStartOf(date, weekStartDay);
      return weeks[start] ?? emptyWeek(start, weekStartDay);
    },
    [weeks, dayIndex, weekStartDay],
  );

  const hasWeek = useCallback(
    (date: string): boolean => {
      const start = dayIndex[date];
      return start !== undefined && weeks[start] !== undefined;
    },
    [weeks, dayIndex],
  );

  /** 日付を含む週が確定済みか。 */
  const isLocked = useCallback((date: string): boolean => weeksRef.current[startOf(date)]?.is_confirmed === true, [startOf]);

  /** 週の一部を書き換える（まだ取得していなければ、空の書式から作る）。 */
  const patchWeek = useCallback(
    (date: string, fn: (w: WeekData) => WeekData) => {
      const start = startOf(date);
      setWeeks((prev) => ({ ...prev, [start]: fn(prev[start] ?? emptyWeek(start, weekStartDay)) }));
    },
    [startOf, weekStartDay],
  );

  // ---- 書き込み（楽観的更新 → 順番に API へ） ----

  /** 失敗の扱い: 確定済み（409）はロックの通知、それ以外はエラーの文言。サーバーの状態を取り直して画面を戻す。 */
  const onSaveError = useCallback(
    async (e: unknown, date: string, fallback: string) => {
      const { message, status } = interpretError(e, fallback);
      if (status === 409) notifyLocked();
      else notify(message, "error");
      if (status !== 401) {
        try { await loadWeekRaw(date, true); } catch { /* 取り直せなくても、エラーの通知は出ている */ }
      }
    },
    [interpretError, notify, notifyLocked, loadWeekRaw],
  );

  /** 保存を、呼んだ順に1つずつ実行する（連続した編集が前後しないように）。 */
  const enqueue = useCallback(
    (date: string, fallback: string, task: () => Promise<void>, onFail?: () => void) => {
      pending.current += 1;
      chain.current = chain.current.then(async () => {
        let failed: unknown = null;
        try {
          await task();
        } catch (e) {
          failed = e;
        }
        pending.current -= 1;
        if (failed !== null) {
          onFail?.(); // 失敗した保存は、元に戻す対象にしない
          await onSaveError(failed, date, fallback);
        }
      });
    },
    [onSaveError],
  );

  const refreshPresets = useCallback(async () => {
    try {
      const r = await apiFetch<{ data: ActivityPreset[] }>("/api/v1/activity-presets");
      setPresets(r.data);
    } catch {
      /* 選択肢が取れなくても、入力はできる */
    }
  }, []);

  /** 履歴に積む。同じ日のサマリーの連続した入力（1.5 秒以内）は、1 つにまとめる（古い方の変更前の値を残す）。積んだ番号を返す。 */
  const pushUndo = useCallback((e: { kind: "segments"; date: string; before: Segment[] } | { kind: "summary"; date: string; before: Partial<DaySummary>; at: number }): number => {
    const stack = undoStack.current;
    const top = stack[stack.length - 1];
    if (e.kind === "summary" && top?.kind === "summary" && top.date === e.date && e.at - top.at < UNDO_MERGE_MS) {
      top.before = { ...e.before, ...top.before };
      top.at = e.at;
      return top.id;
    }
    undoSeq.current += 1;
    stack.push({ ...e, id: undoSeq.current });
    if (stack.length > UNDO_LIMIT) stack.shift();
    setUndoTopDate(stack[stack.length - 1]?.date ?? null);
    return undoSeq.current;
  }, []);

  /** 保存に失敗したとき、その保存の履歴を取り除く。 */
  const dropUndo = useCallback((id: number | null) => {
    if (id === null) return;
    undoStack.current = undoStack.current.filter((x) => x.id !== id);
    setUndoTopDate(undoStack.current[undoStack.current.length - 1]?.date ?? null);
  }, []);

  const clearUndo = useCallback(() => {
    if (undoStack.current.length === 0) return;
    undoStack.current = [];
    setUndoTopDate(null);
  }, []);

  const saveSegments = useCallback(
    (date: string, segments: Segment[], record = true): boolean => {
      if (isLocked(date)) {
        notifyLocked();
        return false;
      }
      const normalized = sortSegments(segments.map((s) => ({ ...s, content: normalizeContent(s.content) })));
      // 変更前のスナップショットを、元に戻す履歴に積む（その日の区間を丸ごと。同じ内容の保存は積まない）
      const beforeSegs = (weeksRef.current[startOf(date)]?.days.find((d) => d.date === date)?.segments ?? []).map((s) => ({ ...s }));
      const entryId = record && JSON.stringify(beforeSegs) !== JSON.stringify(normalized) ? pushUndo({ kind: "segments", date, before: beforeSegs }) : null;
      patchWeek(date, (w) => ({
        ...w,
        days: w.days.map((d) => (d.date === date ? { ...d, segments: normalized, sleep_hours: sleepHoursOf(normalized) } : d)),
      }));
      enqueue(date, "行動を保存できませんでした。", async () => {
        const r = await apiFetch<{ data: { date: string; segments: Segment[]; sleep_hours: number } }>(`/api/v1/days/${date}/activities`, {
          method: "PUT",
          body: { segments: normalized },
        });
        // サーバーが確定した値（睡眠時間は週またぎの集計）で置き換え、使った行動は選択肢に学習される
        patchWeek(date, (w) => ({
          ...w,
          days: w.days.map((d) => (d.date === date ? { ...d, segments: r.data.segments, sleep_hours: r.data.sleep_hours } : d)),
        }));
        await refreshPresets();
      }, () => dropUndo(entryId));
      return true;
    },
    [isLocked, notifyLocked, patchWeek, enqueue, refreshPresets, startOf, pushUndo, dropUndo],
  );

  const saveSummary = useCallback(
    (date: string, patch: Partial<DaySummary>, record = true): boolean => {
      if (isLocked(date)) {
        notifyLocked();
        return false;
      }
      const blank: DaySummary = { morning_mood: null, fatigue: null, day_mood: null, breakfast: null, lunch: null, snack: null, dinner: null, alcohol: null, diary: null };
      // 変更する項目の、変更前の値を履歴に積む（R-03 は変更した項目だけを送る。値が変わらないときは積まない）
      const curSummary: DaySummary = { ...blank, ...weeksRef.current[startOf(date)]?.days.find((d) => d.date === date)?.summary };
      const beforePatch: Partial<DaySummary> = {};
      (Object.keys(patch) as (keyof DaySummary)[]).forEach((k) => { (beforePatch as Record<string, unknown>)[k] = curSummary[k]; });
      const changed = (Object.keys(patch) as (keyof DaySummary)[]).some((k) => curSummary[k] !== (patch[k] ?? null));
      const entryId = record && changed ? pushUndo({ kind: "summary", date, before: beforePatch, at: Date.now() }) : null;
      patchWeek(date, (w) => ({
        ...w,
        days: w.days.map((d) => (d.date === date ? { ...d, summary: { ...blank, ...d.summary, ...patch } } : d)),
      }));
      enqueue(date, "記録を保存できませんでした。", async () => {
        const r = await apiFetch<{ data: { date: string; summary: DaySummary } }>(`/api/v1/days/${date}/summary`, { method: "PATCH", body: patch });
        patchWeek(date, (w) => ({
          ...w,
          days: w.days.map((d) => (d.date === date ? { ...d, summary: { ...blank, ...r.data.summary } } : d)),
        }));
      }, () => dropUndo(entryId));
      return true;
    },
    [isLocked, notifyLocked, patchWeek, enqueue, startOf, pushUndo, dropUndo],
  );

  const saveNotes = useCallback(
    (startDate: string, notes: { weekly_goal?: string | null; weekly_reflection?: string | null }): boolean => {
      if (isLocked(startDate)) {
        notifyLocked();
        return false;
      }
      patchWeek(startDate, (w) => ({ ...w, ...notes }));
      enqueue(startDate, "目標・所感を保存できませんでした。", async () => {
        const cur = weeksRef.current[startOf(startDate)];
        await apiFetch(`/api/v1/weeks/${startOf(startDate)}/notes`, {
          method: "PUT",
          body: { weekly_goal: cur?.weekly_goal ?? null, weekly_reflection: cur?.weekly_reflection ?? null },
        });
      });
      return true;
    },
    [isLocked, notifyLocked, patchWeek, enqueue, startOf],
  );

  const confirmWeek = useCallback(
    async (startDate: string, notes: { weekly_goal: string | null; weekly_reflection: string }, onConfirmed?: () => void): Promise<string | null> => {
      const start = startOf(startDate);
      await chain.current; // それまでの保存が終わってから確定する
      try {
        const r = await apiFetch<{ data: { weekly_goal: string | null; weekly_reflection: string | null; is_confirmed: boolean; confirmed_at: string | null } }>(
          `/api/v1/weeks/${start}/confirm`,
          { method: "POST", body: notes },
        );
        patchWeek(start, (w) => ({ ...w, weekly_goal: r.data.weekly_goal, weekly_reflection: r.data.weekly_reflection, is_confirmed: r.data.is_confirmed, confirmed_at: r.data.confirmed_at }));
      } catch (e) {
        const { message, status } = interpretError(e, "週を完成させられませんでした。");
        if (status === 409) {
          notify("この週はすでに完成しています", "error");
          try { await loadWeekRaw(start, true); } catch { /* 画面は次の取得で戻る */ }
        } else {
          notify(message, "error");
        }
        return null;
      }
      onConfirmed?.(); // 確定は済んだ。メッセージの取得中の表示を、呼び出し側が出せるようにする
      try {
        const r = await apiFetch<{ data: Encouragement }>(`/api/v1/weeks/${start}/encouragement`, { method: "POST" });
        return r.data.message;
      } catch {
        notify("この週を完成させました");
        return null;
      }
    },
    [startOf, patchWeek, interpretError, notify, loadWeekRaw],
  );

  const unconfirmWeek = useCallback(
    async (startDate: string): Promise<boolean> => {
      const start = startOf(startDate);
      await chain.current; // それまでの保存が終わってから解除する
      try {
        const r = await apiFetch<{ data: { weekly_goal: string | null; weekly_reflection: string | null; is_confirmed: boolean; confirmed_at: string | null } }>(
          `/api/v1/weeks/${start}/unconfirm`,
          { method: "POST" },
        );
        patchWeek(start, (w) => ({ ...w, weekly_goal: r.data.weekly_goal, weekly_reflection: r.data.weekly_reflection, is_confirmed: r.data.is_confirmed, confirmed_at: r.data.confirmed_at }));
        clearUndo(); // 解除の前後で履歴がつながらないよう、元に戻す履歴は空にする
        notify("確定を解除しました");
        return true;
      } catch (e) {
        const { message } = interpretError(e, "確定を解除できませんでした。");
        notify(message, "error");
        try { await loadWeekRaw(start, true); } catch { /* 画面は次の取得で戻る */ }
        return false;
      }
    },
    [startOf, patchWeek, interpretError, notify, loadWeekRaw, clearUndo],
  );

  const saveDoctorMemo = useCallback(
    async (memo: string): Promise<boolean> => {
      try {
        const r = await apiFetch<{ data: { doctor_memo: string | null } }>("/api/v1/user/doctor-memo", {
          method: "PUT",
          body: { doctor_memo: memo.trim() === "" ? null : memo },
        });
        setUser((u) => (u ? { ...u, doctor_memo: r.data.doctor_memo } : u));
        return true;
      } catch (e) {
        notify(interpretError(e, "診察メモを保存できませんでした。").message, "error");
        return false;
      }
    },
    [interpretError, notify],
  );

  /** 直前の保存を元に戻す。履歴から 1 つ取り出し、既存の保存（R-02 / R-03）で、DB も元の状態に戻す。やり直しは作らない。 */
  const undo = useCallback(() => {
    const e = undoStack.current[undoStack.current.length - 1];
    if (!e) return;
    if (isLocked(e.date)) {
      notifyLocked();
      return;
    }
    undoStack.current = undoStack.current.slice(0, -1);
    setUndoTopDate(undoStack.current[undoStack.current.length - 1]?.date ?? null);
    if (e.kind === "segments") saveSegments(e.date, e.before, false);
    else saveSummary(e.date, e.before, false);
    setUndoRev((n) => n + 1);
    notify("元に戻しました");
  }, [isLocked, notifyLocked, saveSegments, saveSummary, notify]);

  const notifySaved = useCallback(() => notify("保存しました", "success", undoStack.current.length > 0), [notify]);

  // 履歴があり、その日の週が確定済みでないとき、元に戻せる
  const canUndo = undoTopDate !== null && weeks[dayIndex[undoTopDate] ?? weekStartOf(undoTopDate, weekStartDay)]?.is_confirmed !== true;

  const fetchRecordedDays = useCallback(async (month: string): Promise<string[]> => {
    try {
      const r = await apiFetch<{ data: { month: string; dates: string[] } }>(`/api/v1/activity-days?month=${month}`);
      return r.data.dates;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setUser(null);
      return [];
    }
  }, []);

  const copyActivities = useCallback(
    async (fromDate: string, toDate: string): Promise<boolean> => {
      try {
        const src = hasWeek(fromDate) ? getWeek(fromDate) : await loadWeek(fromDate);
        const day = src.days.find((d) => d.date === fromDate);
        if (!day || day.segments.length === 0) return false;
        return saveSegments(toDate, day.segments.map((s) => ({ ...s })));
      } catch (e) {
        notify(interpretError(e, "コピーする日の行動を読み込めませんでした。").message, "error");
        return false;
      }
    },
    [hasWeek, getWeek, loadWeek, saveSegments, interpretError, notify],
  );

  const deletePreset = useCallback(
    (id: string) => {
      setPresets((prev) => prev.filter((p) => p.id !== id || p.is_sleep));
      apiFetch(`/api/v1/activity-presets/${id}`, { method: "DELETE" }).catch(async (e) => {
        notify(interpretError(e, "選択肢を削除できませんでした。").message, "error");
        await refreshPresets();
      });
    },
    [interpretError, notify, refreshPresets],
  );

  // ---- 認証・利用者 ----

  // 利用者が変わったら（ログイン・ログアウト・別のアカウント）、週のキャッシュと選択肢を入れ替える
  // （未ログイン → ログインの切り替わりでは、捨てるものがない。取得を始めた画面の通信を邪魔しないよう、何もしない）
  const userId = user?.id ?? null;
  const prevUserId = useRef<string | null>(null);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (prevUserId.current !== null && prevUserId.current !== userId) {
      setWeeks({});
      setDayIndex({});
      inflight.current.clear();
    }
    prevUserId.current = userId;
    if (userId) void refreshPresets();
    else setPresets([]);
  }, [userId, refreshPresets]);

  // 起動時に、A-04 でログイン状態を確認する（Cookie のセッションが有効なら 200）
  useEffect(() => {
    let alive = true;
    apiFetch<UserResponse>("/api/v1/user")
      .then((r) => {
        if (alive) setUser(r.data);
      })
      .catch(() => {
        /* 401（未ログイン）や通信失敗は、未ログインとして扱う */
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const login = useCallback(async (email: string, password: string): Promise<void> => {
    const r = await apiFetch<UserResponse>("/api/v1/login", { method: "POST", body: { email, password } });
    setLoggedOut(false);
    setUser(r.data);
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; password_confirmation: string }): Promise<void> => {
      const r = await apiFetch<UserResponse>("/api/v1/register", { method: "POST", body: input });
      setLoggedOut(false);
      setUser(r.data);
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiFetch<null>("/api/v1/logout", { method: "POST" });
    } catch {
      /* 401（すでに切れている）や通信失敗でも、画面は未ログインに戻す */
    }
    setLoggedOut(true);
    setUser(null);
    undoStack.current = [];
    setUndoTopDate(null);
  }, []);

  const activate = useCallback(async (code: string): Promise<void> => {
    const r = await apiFetch<UserResponse>("/api/v1/user/activate", { method: "PATCH", body: { invite_code: code.trim() } });
    setUser(r.data);
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      const r = await apiFetch<UserResponse>("/api/v1/user");
      setUser(r.data);
    } catch {
      /* 通信失敗・401 は、いまの表示のままにする（401 は各操作の失敗時に処理される） */
    }
  }, []);

  const fetchWeekStartSettings = useCallback(async (): Promise<WeekStartSettings> => {
    const r = await apiFetch<{ data: WeekStartSettings }>("/api/v1/user/settings");
    return r.data;
  }, []);

  const saveWeekStart = useCallback(async (date: string): Promise<void> => {
    await apiFetch("/api/v1/user/settings", { method: "PATCH", body: { week_start_date: date } });
    // 画面の利用者情報（今日に有効な開始曜日・P）を最新にし、週の区切りが変わるのでキャッシュを捨てる
    const r = await apiFetch<UserResponse>("/api/v1/user");
    setUser(r.data);
    setWeeks({});
    setDayIndex({});
  }, []);

  const value = useMemo<AppStore>(
    () => ({
      ready, user, loggedOut, today, presets, snack,
      login, register, logout, getWeek, hasWeek, loadWeek, saveSegments, saveSummary, saveNotes, notifyLocked, confirmWeek, unconfirmWeek,
      saveDoctorMemo, fetchRecordedDays, copyActivities, deletePreset, activate, refreshUser, fetchWeekStartSettings, saveWeekStart, notify, notifySaved, dismissSnack, undo, canUndo, undoRev, clearUndo,
    }),
    [ready, user, loggedOut, today, presets, snack, login, register, logout, getWeek, hasWeek, loadWeek, saveSegments,
      saveSummary, saveNotes, notifyLocked, confirmWeek, unconfirmWeek, saveDoctorMemo, fetchRecordedDays, copyActivities, deletePreset,
      activate, refreshUser, fetchWeekStartSettings, saveWeekStart, notify, notifySaved, dismissSnack, undo, canUndo, undoRev, clearUndo],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
