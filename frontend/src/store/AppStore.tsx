"use client";

/**
 * 【新規作成】frontend/src/store/AppStore.tsx
 * 画面全体で共有する状態。
 * - 認証（ログイン・登録・ログアウト・起動時のログイン状態の確認）は、本物の API（A-01〜A-04）につなぐ。
 *   環境変数 NEXT_PUBLIC_USE_REAL_AUTH=false のときだけ、API を使わないモックで動く（画面だけの開発用）。
 * - 週の記録・行動の選択肢・診察メモ・アクティベーションなどは、まだモック（メモリ上の状態）。
 *   今日・シナリオ（とモック時のログイン）だけは localStorage に残し、再読み込みで画面が最初に戻らないようにする。
 * API をつなぐ機能ごとに、各 action の中身を fetch に置き換える（呼ぶ側の画面は変えない）。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DaySummary, Segment, UserData, UserResponse, WeekData } from "@/types/api";
import {
  INITIAL_PRESETS,
  MOCK_ACTIVATION_CODE,
  MOCK_USER,
  buildScenario,
  emptyWeek,
  type Preset,
  type ScenarioName,
} from "@/mocks/rePaceMockData";
import { ApiError, apiFetch } from "@/lib/api";
import { weekStartOf } from "@/lib/date";
import { sleepHoursOf, sortSegments } from "@/lib/time";

const STORAGE_KEY = "repace-mock-session";

/** 認証を本物の API につなぐか（既定は つなぐ。false のときだけモック）。 */
export const USE_REAL_AUTH = process.env.NEXT_PUBLIC_USE_REAL_AUTH !== "false";

/** 確定済みの週を編集しようとしたとき（API なら 403／409 に当たる）のスナックバーの文言。 */
export const LOCKED_WEEK_MESSAGE = "この週は確定済みのため編集できません";

export type SnackKind = "success" | "error" | "info";
export interface Snack {
  id: number;
  message: string;
  kind: SnackKind;
}

interface Persisted {
  loggedIn: boolean;
  user: UserData;
  today: string;
  scenario: ScenarioName;
}

interface AppStore {
  /** localStorage からの復元が終わったか（終わるまで画面は「確認中…」を出す） */
  ready: boolean;
  user: UserData | null;
  /** 利用者がログアウトした直後か（W-01 に「ログアウトしました。」を出すため。ログイン・登録の成功で戻す） */
  loggedOut: boolean;
  today: string;
  scenario: ScenarioName;
  presets: Preset[];
  snack: Snack | null;

  /** ログイン（A-02）。失敗は ApiError（422 認証失敗・429 ロック・403 ログイン済み・status 0 通信失敗）で投げる */
  login: (email: string, password: string) => Promise<void>;
  /** 登録（A-01）。失敗は ApiError（422 は errors に項目ごとのエラー）で投げる */
  register: (input: { name: string; email: string; password: string; password_confirmation: string }) => Promise<void>;
  /** ログアウト（A-03）。サーバー側のセッションが切れていても、画面は未ログインにする */
  logout: () => Promise<void>;
  /** 週の取得（R-01 に当たる）。日付を含む週を返す。記録のない週は空の書式 */
  getWeek: (date: string) => WeekData;
  /**
   * 1日の行動の置き換え（R-02 に当たる）。確定済みの週には書き込まず、スナックバーで知らせて false を返す
   * （画面全体は切り替えない）。下の saveSummary・saveNotes も同じ。
   */
  saveSegments: (date: string, segments: Segment[]) => boolean;
  /** サマリーの一部更新（R-03 に当たる） */
  saveSummary: (date: string, patch: Partial<DaySummary>) => boolean;
  /** 週の目標・所感の保存（R-04 に当たる） */
  saveNotes: (startDate: string, notes: { weekly_goal?: string | null; weekly_reflection?: string | null }) => boolean;
  /** 確定済みの週を触ろうとしたときの通知（スナックバー。エラー扱いで、閉じるまで残す） */
  notifyLocked: () => void;
  /** 週の確定（R-07 に当たる） */
  confirmWeek: (startDate: string) => void;
  /** 診察メモの保存（A-06 に当たる。F-12）。空は null にする */
  saveDoctorMemo: (memo: string) => void;
  /** 行動が1件以上ある日の一覧（R-08 に当たる。F-13 のコピー元の候補） */
  recordedDates: () => string[];
  /** 別の日の行動をその日へ置き換えてコピー（R-01 で取得した区間を R-02 で保存する流れに当たる。F-13） */
  copyActivities: (fromDate: string, toDate: string) => boolean;
  /** 行動の選択肢の削除（P-02 に当たる） */
  deletePreset: (name: string) => void;
  /** アクティベーション（A-05 に当たる）。コードが一致すれば true */
  activate: (code: string) => boolean;
  /** 開発ツール */
  setPremium: (v: boolean) => void;
  setScenario: (s: ScenarioName) => void;
  setToday: (d: string) => void;
  resetMock: () => void;
  /** スナックバー */
  notify: (message: string, kind?: SnackKind) => void;
  dismissSnack: () => void;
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
  const [today, setTodayState] = useState("2026-11-04");
  const [scenario, setScenarioState] = useState<ScenarioName>("standard");
  const [weeks, setWeeks] = useState<Record<string, WeekData>>(() => buildScenario("standard"));
  const [presets, setPresets] = useState<Preset[]>(INITIAL_PRESETS);
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snackSeq = useRef(0);
  // 書き込みの前に「確定済みの週か」を調べるため、最新の週のデータを ref でも持つ
  const weeksRef = useRef(weeks);
  useEffect(() => {
    weeksRef.current = weeks;
  }, [weeks]);

  // 起動時に、前回のログイン状態などを復元する（localStorage が使えなくても動く）。
  // 外部の保存領域（localStorage）を読む処理で、サーバー側の描画と合わせるため、読み込み後に状態へ入れる。
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Persisted;
        if (p.loggedIn && !USE_REAL_AUTH) setUser(p.user);
        if (p.today) setTodayState(p.today);
        if (p.scenario) {
          setScenarioState(p.scenario);
          setWeeks(buildScenario(p.scenario));
        }
      }
    } catch {
      /* 保存領域が使えない環境でも、画面は動く */
    }
    if (!USE_REAL_AUTH) {
      setReady(true);
      return;
    }
    // 本物の認証: 起動時に A-04 でログイン状態を確認する（Cookie のセッションが有効なら 200）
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

  // 状態をlocalStorageに残す
  useEffect(() => {
    if (!ready) return;
    try {
      const p: Persisted = { loggedIn: user !== null, user: user ?? MOCK_USER, today, scenario };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {
      /* 何もしない */
    }
  }, [ready, user, today, scenario]);

  const dismissSnack = useCallback(() => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack(null);
  }, []);

  const notify = useCallback((message: string, kind: SnackKind = "success") => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    snackSeq.current += 1;
    setSnack({ id: snackSeq.current, message, kind });
    // 成功は3秒で消える。エラーは「閉じる」を押すまで残す
    if (kind !== "error") snackTimer.current = setTimeout(() => setSnack(null), 3000);
  }, []);

  const weekStartDay = user?.week_start_day ?? 1;

  const notifyLocked = useCallback(() => notify(LOCKED_WEEK_MESSAGE, "error"), [notify]);

  /** 日付を含む週が確定済みか。 */
  const isLocked = useCallback(
    (date: string): boolean => weeksRef.current[weekStartOf(date, weekStartDay)]?.is_confirmed === true,
    [weekStartDay],
  );

  const getWeek = useCallback(
    (date: string): WeekData => {
      const start = weekStartOf(date, weekStartDay);
      return weeks[start] ?? emptyWeek(start, weekStartDay);
    },
    [weeks, weekStartDay],
  );

  /** 週の一部を書き換える（なければ空の書式から作る）。 */
  const patchWeek = useCallback(
    (date: string, fn: (w: WeekData) => WeekData) => {
      const start = weekStartOf(date, weekStartDay);
      setWeeks((prev) => ({ ...prev, [start]: fn(prev[start] ?? emptyWeek(start, weekStartDay)) }));
    },
    [weekStartDay],
  );

  const saveSegments = useCallback(
    (date: string, segments: Segment[]): boolean => {
      if (isLocked(date)) {
        notifyLocked();
        return false;
      }
      const normalized = sortSegments(segments.map((s) => ({ ...s, content: normalizeContent(s.content) })));
      patchWeek(date, (w) => ({
        ...w,
        days: w.days.map((d) =>
          d.date === date ? { ...d, segments: normalized, sleep_hours: sleepHoursOf(normalized) } : d,
        ),
      }));
      // 使った行動を選択肢に学習する（初めての行動は追加、既存は回数を加算）
      setPresets((prev) => {
        let next = [...prev];
        normalized.forEach((s) => {
          const i = next.findIndex((p) => p.name === s.content);
          if (i >= 0) next[i] = { ...next[i], usage_count: next[i].usage_count + 1 };
          else next = [...next, { name: s.content, is_sleep: s.is_sleep, usage_count: 1 }];
        });
        return next;
      });
      return true;
    },
    [patchWeek, isLocked, notifyLocked],
  );

  const saveSummary = useCallback(
    (date: string, patch: Partial<DaySummary>): boolean => {
      if (isLocked(date)) {
        notifyLocked();
        return false;
      }
      patchWeek(date, (w) => ({
        ...w,
        days: w.days.map((d) =>
          d.date === date
            ? {
                ...d,
                summary: {
                  morning_mood: null, fatigue: null, day_mood: null, breakfast: null, lunch: null,
                  snack: null, dinner: null, alcohol: null, diary: null,
                  ...d.summary,
                  ...patch,
                },
              }
            : d,
        ),
      }));
      return true;
    },
    [patchWeek, isLocked, notifyLocked],
  );

  const saveNotes = useCallback(
    (startDate: string, notes: { weekly_goal?: string | null; weekly_reflection?: string | null }): boolean => {
      if (isLocked(startDate)) {
        notifyLocked();
        return false;
      }
      patchWeek(startDate, (w) => ({ ...w, ...notes }));
      return true;
    },
    [patchWeek, isLocked, notifyLocked],
  );

  const confirmWeek = useCallback(
    (startDate: string) => {
      patchWeek(startDate, (w) => ({ ...w, is_confirmed: true, confirmed_at: `${today}T21:00:00+09:00` }));
    },
    [patchWeek, today],
  );

  const saveDoctorMemo = useCallback((memo: string) => {
    setUser((u) => (u ? { ...u, doctor_memo: memo.trim() === "" ? null : memo } : u));
  }, []);

  const recordedDates = useCallback((): string[] => {
    const out: string[] = [];
    Object.values(weeks).forEach((w) => w.days.forEach((d) => { if (d.segments.length > 0) out.push(d.date); }));
    return out.sort();
  }, [weeks]);

  const copyActivities = useCallback(
    (fromDate: string, toDate: string): boolean => {
      const src = weeksRef.current[weekStartOf(fromDate, weekStartDay)]?.days.find((d) => d.date === fromDate);
      if (!src || src.segments.length === 0) return false;
      return saveSegments(toDate, src.segments.map((s) => ({ ...s })));
    },
    [saveSegments, weekStartDay],
  );

  const deletePreset = useCallback((name: string) => {
    setPresets((prev) => prev.filter((p) => p.name !== name || p.is_sleep));
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<void> => {
    if (!USE_REAL_AUTH) {
      // モック: fail@example.com は認証失敗（422）、locked@example.com は24時間ロック（429）、それ以外は成功
      await new Promise((r) => setTimeout(r, 450));
      const mail = email.trim().toLowerCase();
      if (mail === "locked@example.com") {
        throw new ApiError(429, "ログインに5回失敗したため、24時間ログインできません。時間をおいてからやり直してください。");
      }
      if (mail === "fail@example.com") {
        throw new ApiError(422, "メールアドレスまたはパスワードが正しくありません。", {
          email: ["メールアドレスまたはパスワードが正しくありません。"],
        });
      }
      setUser({ ...MOCK_USER, email: mail, has_premium_access: false });
      return;
    }
    const r = await apiFetch<UserResponse>("/api/v1/login", { method: "POST", body: { email, password } });
    setLoggedOut(false);
    setUser(r.data);
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; password_confirmation: string }): Promise<void> => {
      if (!USE_REAL_AUTH) {
        // モック: dup@example.com は「すでに登録されています」（422）、それ以外は成功
        await new Promise((r) => setTimeout(r, 500));
        const mail = input.email.trim().toLowerCase();
        if (mail === "dup@example.com") {
          throw new ApiError(422, "このメールアドレスはすでに登録されています。", {
            email: ["このメールアドレスはすでに登録されています。"],
          });
        }
        setUser({ ...MOCK_USER, name: input.name.trim(), email: mail, has_premium_access: false });
        return;
      }
      const r = await apiFetch<UserResponse>("/api/v1/register", { method: "POST", body: input });
      setLoggedOut(false);
      setUser(r.data);
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    if (USE_REAL_AUTH) {
      try {
        await apiFetch<null>("/api/v1/logout", { method: "POST" });
      } catch {
        /* 401（すでに切れている）や通信失敗でも、画面は未ログインに戻す */
      }
    }
    setLoggedOut(true);
    setUser(null);
  }, []);

  const activate = useCallback((code: string): boolean => {
    if (code.trim().toUpperCase() !== MOCK_ACTIVATION_CODE) return false;
    setUser((u) => (u ? { ...u, has_premium_access: true } : u));
    return true;
  }, []);

  const setPremium = useCallback((v: boolean) => {
    setUser((u) => (u ? { ...u, has_premium_access: v } : u));
  }, []);

  const setScenario = useCallback((s: ScenarioName) => {
    setScenarioState(s);
    setWeeks(buildScenario(s));
    setPresets(INITIAL_PRESETS);
  }, []);

  const setToday = useCallback((d: string) => setTodayState(d), []);

  const resetMock = useCallback(() => {
    setWeeks(buildScenario(scenario));
    setPresets(INITIAL_PRESETS);
  }, [scenario]);

  const value = useMemo<AppStore>(
    () => ({
      ready, user, loggedOut, today, scenario, presets, snack,
      login, register, logout, getWeek, saveSegments, saveSummary, saveNotes, notifyLocked, confirmWeek,
      saveDoctorMemo, recordedDates, copyActivities, deletePreset, activate, setPremium, setScenario, setToday, resetMock, notify, dismissSnack,
    }),
    [ready, user, loggedOut, today, scenario, presets, snack, login, register, logout, getWeek, saveSegments,
      saveSummary, saveNotes, notifyLocked, confirmWeek, saveDoctorMemo, recordedDates, copyActivities, deletePreset, activate, setPremium, setScenario, setToday,
      resetMock, notify, dismissSnack],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
