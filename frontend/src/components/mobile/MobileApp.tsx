"use client";

/**
 * 【新規作成】frontend/src/components/mobile/MobileApp.tsx
 * W-06 スマホ版メイン画面（1日1画面。md 未満の幅で表示。設計書 3.5）。
 * - 上端固定ヘッダー（position: sticky）: アプリ名・メニュー（☰）の横にバージョン（Ver.x.y.z）、週表示エリア、日付見出し。
 * - 週の移動: 週表示エリアの左右スワイプ・矢印・タップ（カレンダー）。日の移動: 画面中央の左右スワイプ・日付見出しの矢印。
 * - 未来の週へは進めない（バウンドで示す）。週の境目では前後の週へ自動で移る。
 * - 行動の入力フォームが開いている間は、横スワイプと日の矢印を無効にする（時刻を回す指のぶれによる誤遷移を防ぐ）。
 * - 未保存の入力（フォームの変更、上限超えの食事・日記）があるまま移動しようとしたら、確認ダイアログを出す。
 * - 気分・疲労感 → 行動 → 食事・日記 → 週の目標・所感・確定の順に縦スクロールで並べる。体調グラフは出さない。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { useWeekNav } from "@/components/common/useWeekNav";
import { VersionLabel } from "@/components/common/VersionLabel";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { CalendarModal } from "@/components/common/CalendarModal";
import { ManualLink } from "@/components/common/ManualLink";
import { Snackbar } from "@/components/common/Snackbar";
import { DoctorMemoModal } from "@/components/memo/DoctorMemoModal";
import { LockedOverlay } from "@/components/common/LockedOverlay";
import { addDays, mdWithWeekday } from "@/lib/date";
import { MoodSection } from "./MoodSection";
import { ActivitySection } from "./ActivitySection";
import { MealDiarySection } from "./MealDiarySection";
import { WeekNotes } from "./WeekNotes";

interface Props {
  date: string;
  setDate: (d: string) => void;
}

export function MobileApp({ date, setDate }: Props) {
  const router = useRouter();
  const { logout, loadWeek, undo, canUndo, undoRev, clearUndo } = useAppStore();
  const nav = useWeekNav(date);
  const { week } = nav;
  const day = week.days.find((d) => d.date === date) ?? week.days[0];
  const readOnly = week.is_confirmed;

  const [menuOpen, setMenuOpen] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [logoutAsk, setLogoutAsk] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  // フォームの状態は、その日に属する（日や週が変わると、自然に破棄される）
  const [fs, setFs] = useState({ date, open: false, dirty: false, over: false });
  const cur = fs.date === date ? fs : { date, open: false, dirty: false, over: false };
  const formOpen = cur.open;
  const formDirty = cur.dirty;
  const textOver = cur.over;
  const [bounce, setBounce] = useState<"week" | "day" | null>(null);
  const [anim, setAnim] = useState<"next" | "prev" | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const unsaved = formDirty || textOver;

  /** その日の状態を更新する（値が同じなら、状態を作り直さない）。 */
  const patchFs = useCallback(
    (patch: Partial<{ open: boolean; dirty: boolean; over: boolean }>) =>
      setFs((s) => {
        const base = s.date === date ? s : { date, open: false, dirty: false, over: false };
        const next = { ...base, ...patch };
        return next.open === base.open && next.dirty === base.dirty && next.over === base.over && s.date === date ? s : next;
      }),
    [date],
  );
  const onFormChange = useCallback((open: boolean, dirty: boolean) => patchFs({ open, dirty }), [patchFs]);
  const setTextOver = useCallback((over: boolean) => patchFs({ over }), [patchFs]);

  // 表示する日が変わったら、元に戻す履歴を空にする（Q-115）
  useEffect(() => { clearUndo(); }, [date, clearUndo]);

  // メニューの外をタップしたら閉じる
  useEffect(() => {
    if (!menuOpen) return;
    const h = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", h);
    return () => document.removeEventListener("pointerdown", h);
  }, [menuOpen]);

  /** 移動の前に、未保存の入力があれば確認する。 */
  const guard = (action: () => void) => {
    if (unsaved) setPending(() => action);
    else action();
  };

  const doBounce = (kind: "week" | "day") => {
    setBounce(kind);
    window.setTimeout(() => setBounce(null), 420);
  };

  const goDate = (d: string, dir: "next" | "prev") => {
    setAnim(dir);
    setDate(d);
  };

  const nextDay = () => {
    const i = week.days.findIndex((d) => d.date === date);
    if (i < week.days.length - 1) return guard(() => goDate(week.days[i + 1].date, "next"));
    if (nav.canNextWeek) return guard(() => goDate(nav.entryDate(nav.nextWeekDate), "next"));
    doBounce("day");
  };
  const prevDay = () => {
    const i = week.days.findIndex((d) => d.date === date);
    if (i > 0) return guard(() => goDate(week.days[i - 1].date, "prev"));
    guard(() => goDate(addDays(week.start_date, -1), "prev"));
  };
  /** 次の週の表示する日: 今日を含む週なら今日、それ以外はその週の最初の日。週の終わりは、サーバーが返す実際の範囲で見る（短い週があるため）。 */
  const nextWeek = () => {
    if (!nav.canNextWeek) return doBounce("week");
    guard(() => {
      void loadWeek(nav.nextWeekDate)
        .then((w) => goDate(w.start_date <= nav.today && nav.today <= w.end_date ? nav.today : w.start_date, "next"))
        .catch(() => goDate(nav.entryDate(nav.nextWeekDate), "next"));
    });
  };
  const prevWeek = () => guard(() => { void nav.prevWeekStart().then((d) => goDate(nav.entryDate(d), "prev")); });

  // ---- スワイプ（日: 画面中央、週: 週表示エリア） ----
  const touch = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  const start = (e: React.TouchEvent, lockable: boolean) => {
    const t = e.touches[0];
    const target = e.target as HTMLElement;
    const blocked = target.closest("[data-no-swipe],input,textarea,select,[role=slider],[role=listbox]");
    touch.current = { x: t.clientX, y: t.clientY, ok: !blocked && !(lockable && formOpen) };
  };
  const end = (e: React.TouchEvent, onLeft: () => void, onRight: () => void) => {
    const s = touch.current;
    touch.current = null;
    if (!s?.ok) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dy) < Math.abs(dx) * 0.6) (dx < 0 ? onLeft : onRight)();
  };

  const goPreview = () => guard(() => router.push(`/preview?date=${date}`));
  const dayArrowDisabled = formOpen;

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        {/* 最上段: アプリ名、バージョン、メニュー（☰） */}
        <div className="flex h-11 items-center justify-between px-3">
          <span className="text-base font-bold tracking-wide text-brand-700">RePace</span>
          <div className="relative flex items-center gap-1" ref={menuRef}>
            <VersionLabel />
            <button
              type="button"
              aria-label="直前の操作を元に戻す"
              disabled={!canUndo}
              onClick={undo}
              className="flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-xl font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-30"
            >
              <span aria-hidden="true">↶</span>
            </button>
            <button
              type="button"
              aria-label="メニュー"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-bold hover:bg-brand-50"
            >
              <span aria-hidden="true" className="text-lg">☰</span>
              <span className="text-xs">メニュー</span>
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
                <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); goPreview(); }} className="block min-h-12 w-full px-4 text-left text-sm hover:bg-brand-50">PDFプレビュー（表示中の週）</button>
                <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); setMemoOpen(true); }} className="block min-h-12 w-full border-t border-line-soft px-4 text-left text-sm hover:bg-brand-50">診察メモ</button>
                <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); guard(() => router.push("/settings")); }} className="block min-h-12 w-full border-t border-line-soft px-4 text-left text-sm hover:bg-brand-50">設定</button>
                <ManualLink role="menuitem" onClick={() => setMenuOpen(false)} className="block min-h-12 w-full border-t border-line-soft px-4 py-3 text-left text-sm hover:bg-brand-50"><span aria-hidden="true">📖 </span>使い方ガイド</ManualLink>
                <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); setLogoutAsk(true); }} className="block min-h-12 w-full border-t border-line-soft px-4 text-left text-sm font-bold text-red-700 hover:bg-red-50">ログアウト</button>
              </div>
            )}
          </div>
        </div>

        {/* 週表示エリア（左右スワイプ・矢印・タップでカレンダー） */}
        <div
          className={`mx-3 mb-1.5 flex h-11 items-center justify-between rounded-xl border border-brand-200 bg-brand-50 ${bounce === "week" ? "rp-bounce" : ""}`}
          style={{ touchAction: "pan-y" }}
          onTouchStart={(e) => start(e, false)}
          onTouchEnd={(e) => end(e, nextWeek, prevWeek)}
        >
          <button type="button" aria-label="前の週" onClick={prevWeek} className="flex h-11 w-11 items-center justify-center text-lg text-brand-700">‹</button>
          <button type="button" aria-label="週を選ぶ（カレンダー）" onClick={() => guard(() => setCalendar(true))} className="min-h-11 flex-1 text-sm font-bold">
            {mdWithWeekday(week.start_date)} 〜 {mdWithWeekday(week.end_date)}
          </button>
          <button type="button" aria-label="次の週" aria-disabled={!nav.canNextWeek} onClick={nextWeek} className={`flex h-11 w-11 items-center justify-center text-lg text-brand-700 ${nav.canNextWeek ? "" : "opacity-30"}`}>›</button>
        </div>

        {/* 日付見出し（フォームが開いている間は矢印を無効に） */}
        <div className={`mx-3 mb-2 flex h-11 items-center justify-between rounded-xl border border-line bg-surface ${bounce === "day" ? "rp-bounce" : ""}`}>
          <button type="button" aria-label="前の日" disabled={dayArrowDisabled} onClick={prevDay} className="flex h-11 w-11 items-center justify-center text-lg text-brand-700 disabled:opacity-30">‹</button>
          <div className="flex items-center gap-2 text-sm font-bold">
            {mdWithWeekday(date)}
            {readOnly && <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-brand-700">確定済み</span>}
            {date === nav.today && <span className="rounded-full bg-warm-200 px-2 py-0.5 text-[11px] text-ink">今日</span>}
          </div>
          <button type="button" aria-label="次の日" aria-disabled={dayArrowDisabled} disabled={dayArrowDisabled} onClick={nextDay} className="flex h-11 w-11 items-center justify-center text-lg text-brand-700 disabled:opacity-30">›</button>
        </div>
        {formOpen && <p className="pb-1 text-center text-[11px] text-muted">入力中は、日の切り替えを止めています</p>}
      </header>

      <main
        className="flex-1 pb-28"
        style={{ touchAction: "pan-y" }}
        onTouchStart={(e) => start(e, true)}
        onTouchEnd={(e) => end(e, nextDay, prevDay)}
      >
        <div key={`day-${date}`} className={anim === "next" ? "rp-slide-next" : anim === "prev" ? "rp-slide-prev" : ""}>
          <LockedOverlay locked={readOnly}><MoodSection date={date} summary={day.summary} readOnly={readOnly} /></LockedOverlay>
          <ActivitySection
            date={date}
            segments={day.segments}
            sleepHours={day.sleep_hours}
            readOnly={readOnly}
            onFormChange={onFormChange}
          />
          <LockedOverlay locked={readOnly}><MealDiarySection key={undoRev} date={date} summary={day.summary} readOnly={readOnly} onUnsavedChange={setTextOver} /></LockedOverlay>
        </div>
        <WeekNotes key={`week-${week.start_date}`} week={week} today={nav.today} />
        <p className="px-4 pt-3 text-center text-xs text-muted">体調グラフは、PDFプレビュー（メニュー）で確認できます。</p>
      </main>

      <Snackbar />
      <DoctorMemoModal open={memoOpen} onClose={() => setMemoOpen(false)} />

      <CalendarModal
        open={calendar}
        selected={date}
        max={nav.maxDate}
        onSelect={(d) => { setCalendar(false); goDate(nav.entryDate(d), d >= date ? "next" : "prev"); }}
        onClose={() => setCalendar(false)}
      />
      <ConfirmDialog
        open={pending !== null}
        title="入力した内容はまだ保存されていません。移動しますか？"
        confirmLabel="移動する"
        onConfirm={() => { const a = pending; setPending(null); setFs({ date, open: false, dirty: false, over: false }); a?.(); }}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={logoutAsk}
        title="ログアウトしますか？"
        confirmLabel="ログアウト"
        danger
        onConfirm={() => { setLogoutAsk(false); void logout().then(() => router.replace("/login?logged_out=1")); }}
        onCancel={() => setLogoutAsk(false)}
      />
    </div>
  );
}
