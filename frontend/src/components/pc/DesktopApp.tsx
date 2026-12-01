"use client";

/**
 * 【新規作成】frontend/src/components/pc/DesktopApp.tsx
 * W-03 PC版メイン画面（週間俯瞰。md 以上の幅で表示。設計書 3.3）。紙の生活記録表と同じ A4 横向きのシートを画面に収める。
 * 用紙の外の上下の帯とパネルにボタン・メッセージを置く（シートの中に画面用の部品を足さない）:
 * - 上の帯（ツールバー）: 週の移動（前の週・次の週・カレンダー）、週の期間、確定済みの表示、
 *   「PDFプレビュー」「設定」「ログアウト」、右端にバージョン（Ver.x.y.z）。
 * - シート: 画面の幅・高さに収まるよう縮小して表示（transform: scale。下限 0.6。印刷には影響しない）。
 *   行動はグリッド上のドラッグ（空き時間）または日パネルの「行動を追加」で作り、区間をクリックして編集する。
 *   今週の目標・所感はシートの枠で直接入力する。体調グラフは表示のみ。
 * - 日パネル（右横）: 行の日付をクリックして開く。気分・疲労感・食事・日記を入力する。
 * - 下の帯（ステータスバー）: 左にメッセージ表示エリア（高さ固定）、右に「所感を保存してこの週を完成させる」ボタン。
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Segment, WeekData } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { useWeekNav } from "@/components/common/useWeekNav";
import { PX_PER_MM, SHEET_H_PX, SHEET_W_PX, useFitScale } from "@/components/common/useFitScale";
import { VersionLabel } from "@/components/common/VersionLabel";
import { CalendarModal } from "@/components/common/CalendarModal";
import { ManualLink } from "@/components/common/ManualLink";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { LockedOverlay } from "@/components/common/LockedOverlay";
import { EncouragementDialog } from "@/components/common/EncouragementDialog";
import { useCheer } from "@/components/common/useCheer";
import { DoctorMemoModal } from "@/components/memo/DoctorMemoModal";
import { ActivityForm } from "@/components/common/ActivityForm";
import type { SheetInteractive } from "@/components/sheet/Sheet";
import { FittedSheet } from "@/components/sheet/FittedSheet";
import { DayPanel } from "./DayPanel";
import { GOAL_LIMIT, REFLECTION_LIMIT, REFLECTION_PLACEHOLDER, countChars } from "@/lib/chars";
import { md, mdWithWeekday } from "@/lib/date";
import { confirmOnEnter } from "@/lib/enterConfirm";
import { defaultEnd, defaultStart, sortSegments, toTime } from "@/lib/time";

interface Props {
  date: string;
  setDate: (d: string) => void;
}

export function DesktopApp({ date, setDate }: Props) {
  const router = useRouter();
  const { logout, today, user, undo, canUndo, clearUndo } = useAppStore();
  const nav = useWeekNav(date);
  const { week } = nav;
  const [calendar, setCalendar] = useState(false);
  const [logoutAsk, setLogoutAsk] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);

  // 週を切り替えたら、元に戻す履歴を空にする（Q-115）
  useEffect(() => { clearUndo(); }, [week.start_date, clearUndo]);

  // Ctrl+Z（Mac は Cmd+Z）で、直前の保存を元に戻す。入力欄・選択ボックス・ダイアログが開いている間は、ブラウザ標準の動きを優先する
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input,textarea,select,[contenteditable=true],[contenteditable=\"\"]")) return;
      if (document.querySelector("[role=dialog],[role=listbox]")) return;
      if (!canUndo) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, canUndo]);

  const guard = (a: () => void) => (unsaved ? setPending(() => a) : a());
  const goWeek = (d: string) => guard(() => setDate(d));
  const nextStart = nav.nextWeekDate;
  const onUnsavedChange = useCallback((u: boolean) => setUnsaved(u), []);

  return (
    <div className="flex h-dvh flex-col bg-paper">
      {/* 上の帯（ツールバー） */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
        <button type="button" aria-label="前の週" onClick={() => guard(() => { void nav.prevWeekStart().then((d) => setDate(nav.entryDate(d))); })} className="min-h-9 min-w-9 rounded-lg border border-gray-400 hover:bg-brand-50">‹</button>
        <button type="button" onClick={() => setCalendar(true)} aria-label="週を選ぶ（カレンダー）" className="min-h-9 rounded-lg border border-brand-200 bg-brand-50 px-5 text-sm font-bold">
          {mdWithWeekday(week.start_date)} 〜 {mdWithWeekday(week.end_date)}
        </button>
        <button type="button" aria-label="次の週" disabled={!nav.canNextWeek} onClick={() => goWeek(nav.entryDate(nextStart))} className="min-h-9 min-w-9 rounded-lg border border-gray-400 hover:bg-brand-50 disabled:opacity-30">›</button>
        {/* 週の表示ボタンと同じカレンダーを開く。幅が足りないときは省き、中央のユーザー名の幅を確保する */}
        <button type="button" onClick={() => setCalendar(true)} className="hidden min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:block">カレンダー</button>
        {week.is_confirmed && (
          <span className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-bold text-muted">確定済み（{week.confirmed_at?.slice(0, 10).replaceAll("-", "/")}）</span>
        )}
        {/* 中央: ログイン中のユーザー名（長い名前は省略し、全体は title で見られる） */}
        <div className="min-w-0 flex-1 px-2 text-center">
          {user && (
            <span title={user.name} aria-label={`ログイン中のユーザー: ${user.name}`} className="block truncate text-sm font-bold text-ink">
              {user.name}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="直前の操作を元に戻す"
            title="直前の保存を元に戻す（Ctrl+Z）"
            className="min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 disabled:opacity-30 xl:px-4"
          >
            ↶ 元に戻す
          </button>
          <button type="button" onClick={() => guard(() => router.push(`/preview?date=${week.start_date}`))} className="min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:px-4">PDFプレビュー</button>
          <button type="button" onClick={() => setMemoOpen(true)} className="min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:px-4">診察メモ</button>
          <ManualLink className="inline-flex min-h-9 items-center rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:px-4"><span aria-hidden="true">📖&nbsp;</span>使い方ガイド</ManualLink>
          <button type="button" onClick={() => guard(() => router.push("/settings"))} className="min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:px-4">設定</button>
          <button type="button" onClick={() => setLogoutAsk(true)} className="min-h-9 rounded-lg border border-gray-400 px-3 text-xs hover:bg-brand-50 xl:px-4">ログアウト</button>
          <VersionLabel className="ml-1" />
        </div>
      </header>

      <WeekWorkspace key={week.start_date} week={week} today={today} date={date} onUnsavedChange={onUnsavedChange} guard={guard} />

      <DoctorMemoModal open={memoOpen} onClose={() => setMemoOpen(false)} />
      <CalendarModal open={calendar} selected={week.start_date} max={nav.maxDate} onSelect={(d) => { setCalendar(false); goWeek(nav.entryDate(d)); }} onClose={() => setCalendar(false)} />
      <ConfirmDialog
        open={pending !== null}
        title="入力した内容はまだ保存されていません。移動しますか？"
        confirmLabel="移動する"
        onConfirm={() => { const a = pending; setPending(null); setUnsaved(false); a?.(); }}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog open={logoutAsk} title="ログアウトしますか？" confirmLabel="ログアウト" danger onConfirm={() => { setLogoutAsk(false); void logout().then(() => router.replace("/login?logged_out=1")); }} onCancel={() => setLogoutAsk(false)} />
    </div>
  );
}

type Pop =
  | { mode: "add"; date: string; start: string; end: string; x: number; y: number }
  | { mode: "edit"; date: string; index: number; x: number; y: number };

/** 週ごとの作業領域（シート・日パネル・ステータスバー）。週が変わると作り直す（下書きを破棄）。 */
function WeekWorkspace({ week, today, date, onUnsavedChange, guard }: { week: WeekData; today: string; date: string; onUnsavedChange: (u: boolean) => void; guard: (a: () => void) => void }) {
  const { saveSegments, saveNotes, confirmWeek, unconfirmWeek, notify, notifySaved, notifyLocked, snack, dismissSnack, undo, undoRev } = useAppStore();
  const [fitRef, scale] = useFitScale(true, 0.6);
  const initialDay = week.days.some((d) => d.date === date) ? date : week.days[0].date;
  const [selected, setSelected] = useState<string>(initialDay);
  const [selection, setSelection] = useState<{ date: string; start: number; end: number } | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [popDirty, setPopDirty] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [goal, setGoal] = useState(week.weekly_goal ?? "");
  const [reflection, setReflection] = useState(week.weekly_reflection ?? "");
  const [asking, setAsking] = useState(false);
  const [unAsking, setUnAsking] = useState(false);
  const cheer = useCheer();

  const locked = week.is_confirmed;
  const day = week.days.find((d) => d.date === selected) ?? week.days[0];

  const closePop = () => {
    setPop(null);
    setSelection(null);
    setPopDirty(false);
  };

  const place = (x: number, y: number) => ({
    x: Math.max(8, Math.min(x + 10, window.innerWidth - 348)),
    y: Math.max(56, Math.min(y + 10, window.innerHeight - 470)),
  });

  const interactive: SheetInteractive = {
    selectedDate: selected,
    readOnly: locked,
    onLockedAttempt: notifyLocked,
    selection,
    onSelectDay: (d) => guard(() => { setSelected(d); }),
    onDragCreate: (d, start, end, at) => {
      if (at.x < 0) return setSelection({ date: d, start, end });
      setSelection({ date: d, start, end });
      setPop({ mode: "add", date: d, start: toTime(start), end: toTime(Math.max(end, start + 15)), ...place(at.x, at.y) });
    },
    onEditSegment: (d, index, at) => {
      setSelected(d);
      setPop({ mode: "edit", date: d, index, ...place(at.x, at.y) });
    },
  };

  const addFromPanel = () => {
    const segs = sortSegments(day.segments);
    const s = defaultStart(segs);
    setPop({ mode: "add", date: day.date, start: s, end: defaultEnd(s), x: Math.max(8, window.innerWidth - 740), y: 140 });
  };

  const popDay = pop ? week.days.find((d) => d.date === pop.date)! : null;
  const atEnd = today >= week.end_date;
  const canConfirm = !locked && atEnd && reflection.trim() !== "" && countChars(reflection) <= REFLECTION_LIMIT;
  const why = locked ? null : !atEnd ? `${md(week.end_date)}（最終日）から完成できます` : reflection.trim() === "" ? "所感を入力すると押せます" : null;

  const goalLeft = GOAL_LIMIT - countChars(goal);
  const refLeft = REFLECTION_LIMIT - countChars(reflection);
  const noteInput = "w-full bg-transparent outline-none focus:bg-brand-50 disabled:bg-transparent";

  return (
    <>
      <div className="flex min-h-0 flex-1 gap-3 p-3">
        {/* 週間シート: 独立したカード */}
        <div ref={fitRef} className="relative min-w-0 flex-1 overflow-auto rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
          <div style={{ width: SHEET_W_PX * scale, height: SHEET_H_PX * scale }} className="mx-auto shrink-0">
            <div className="origin-top-left" style={{ transform: `scale(${scale})`, width: `${277 * PX_PER_MM}px` }}>
              <FittedSheet
                tone="screen"
                fitNote={false}
                week={week}
                interactive={interactive}
                goalSlot={
                  <LockedOverlay locked={locked} className="flex w-full items-center gap-1">
                    <span className="shrink-0 font-bold">今週の目標:</span>
                    <input
                      aria-label="今週の目標"
                      value={goal}
                      disabled={locked}
                      onChange={(e) => setGoal(e.target.value)}
                      onKeyDown={confirmOnEnter}
                      onBlur={() => { if (countChars(goal) <= GOAL_LIMIT) { if (saveNotes(week.start_date, { weekly_goal: goal === "" ? null : goal })) notify("保存しました"); } }}
                      className={`${noteInput} font-bold`}
                    />
                    <span className={`shrink-0 text-[6pt] ${goalLeft < 0 ? "font-bold text-danger" : "text-gray-400"}`}>{goalLeft >= 0 ? `残り${goalLeft}` : `超過${-goalLeft}`}</span>
                  </LockedOverlay>
                }
                reflectionSlot={
                  <LockedOverlay locked={locked} className="h-full">
                    <textarea
                      aria-label="今週の所感"
                      value={reflection}
                      disabled={locked}
                      placeholder={REFLECTION_PLACEHOLDER}
                      onChange={(e) => setReflection(e.target.value)}
                      onBlur={() => { if (countChars(reflection) <= REFLECTION_LIMIT) { if (saveNotes(week.start_date, { weekly_reflection: reflection === "" ? null : reflection })) notify("保存しました"); } }}
                      className={`${noteInput} h-full resize-none`}
                    />
                    <span className={`pointer-events-none absolute bottom-0 right-1 text-[6pt] ${refLeft < 0 ? "font-bold text-danger" : "text-gray-400"}`}>{refLeft >= 0 ? `残り${refLeft}文字` : `超過${-refLeft}文字`}</span>
                  </LockedOverlay>
                }
              />
            </div>
          </div>
        </div>

        {/* 日パネル */}
        <aside aria-label="日の記録" className="w-[360px] shrink-0 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <LockedOverlay locked={locked}>
            <DayPanel key={`${day.date}-${locked}-${undoRev}`} day={day} isToday={day.date === today} readOnly={locked} onAddActivity={addFromPanel} copyDisabled={pop !== null} onUnsavedChange={onUnsavedChange} />
          </LockedOverlay>
        </aside>
      </div>

      {/* 下の帯（ステータスバー） */}
      <footer className="flex h-16 shrink-0 items-center gap-4 border-t border-line bg-surface px-4">
        <div aria-live={snack?.kind === "error" ? "assertive" : "polite"} role="status" className="flex h-10 flex-1 items-center rounded-lg bg-gray-100 px-3 text-sm">
          {snack ? (
            <span className={snack.kind === "error" ? "font-bold text-danger" : "text-ink"}>
              ● {snack.message}
              {snack.undoable && <button type="button" onClick={undo} className="ml-3 rounded border border-brand-600 px-2 text-xs font-bold text-brand-700 hover:bg-brand-50">元に戻す</button>}
              {snack.kind === "error" && <button type="button" onClick={dismissSnack} className="ml-3 rounded border border-gray-400 px-2 text-xs">閉じる</button>}
            </span>
          ) : (
            <span className="text-gray-400">（メッセージ表示エリア・高さ固定）</span>
          )}
        </div>
        {locked ? (
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-brand-700">確定済み。閲覧と印刷のみできます</span>
            <button
              type="button"
              onClick={() => setUnAsking(true)}
              className="min-h-9 rounded-lg border border-brand-600 px-3 text-xs font-bold text-brand-700 hover:bg-brand-50"
            >
              確定を解除して編集する
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => setAsking(true)}
              className="min-h-11 rounded-xl bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700 disabled:bg-gray-300 disabled:text-gray-500"
            >
              所感を保存してこの週を完成させる
            </button>
            {why && <span className="text-xs text-muted">{why}</span>}
          </div>
        )}
      </footer>

      {/* 行動の入力フォーム（ポップオーバー） */}
      {pop && popDay && (
        <>
        {/* 背後を少し沈めて、ポップオーバーを手前にしっかり浮かせる（背後のグリッド線と干渉させない） */}
        <div className="pointer-events-none fixed inset-0 z-40 bg-stone-900/10" aria-hidden="true" />
        <div className="fixed z-50 max-h-[80vh] w-80 overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl" style={{ left: pop.x, top: pop.y }}>
          {pop.mode === "add" ? (
            <ActivityForm
              key={`add-${pop.date}-${pop.start}-${pop.end}`}
              mode="add"
              variant="select"
              plain
              shortcutCount={8}
              initial={{ start: pop.start, end: pop.end, content: "", is_sleep: false, is_highlight: false }}
              daySegments={popDay.segments}
              onSave={(next: Segment[]) => { if (saveSegments(pop.date, next)) notifySaved(); closePop(); }}
              onCancel={closePop}
              onDirtyChange={setPopDirty}
            />
          ) : (
            <ActivityForm
              key={`edit-${pop.date}-${pop.index}`}
              mode="edit"
              variant="select"
              plain
              shortcutCount={8}
              editIndex={pop.index}
              initial={popDay.segments[pop.index]}
              daySegments={popDay.segments}
              onSave={(next: Segment[]) => { if (saveSegments(pop.date, next)) notifySaved(); closePop(); }}
              onDelete={() => setDeleting(pop.index)}
              onCancel={closePop}
              onDirtyChange={setPopDirty}
            />
          )}
          {popDirty && <span className="sr-only" role="status">未保存の変更があります</span>}
        </div>
        </>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="この行動を削除しますか？"
        confirmLabel="削除する"
        danger
        onConfirm={() => {
          if (deleting !== null && pop) {
            saveSegments(pop.date, popDay!.segments.filter((_, i) => i !== deleting));
            notifySaved();
          }
          setDeleting(null);
          closePop();
        }}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={asking}
        title="この週を完成させます"
        message={
          <>
            <p>完成すると、この週の記録は変更できなくなります（表示と印刷はできます）。よろしいですか？</p>
            <p className="mt-2">最終日の夜までの行動（〜24:00）は入力しましたか？ 完成後は追加できません。</p>
          </>
        }
        confirmLabel="完成させる"
        onConfirm={() => {
          setAsking(false);
          // 所感も一緒に送って確定（R-07）し、続けて労いメッセージ（R-09）を取る
          cheer.run((onConfirmed) => confirmWeek(week.start_date, { weekly_goal: goal === "" ? null : goal, weekly_reflection: reflection }, onConfirmed));
        }}
        onCancel={() => setAsking(false)}
      />
      <ConfirmDialog
        open={unAsking}
        title="確定を解除しますか？"
        message={<p>この週の確定を解除して、再び編集できるようにしますか？（入力済みの所感はそのまま残ります）</p>}
        confirmLabel="解除する"
        onConfirm={() => {
          setUnAsking(false);
          void unconfirmWeek(week.start_date);
        }}
        onCancel={() => setUnAsking(false)}
      />
      <EncouragementDialog message={cheer.message} waiting={cheer.waiting} onClose={cheer.close} />
    </>
  );
}

