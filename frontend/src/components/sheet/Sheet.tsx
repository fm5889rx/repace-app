"use client";

/**
 * 【新規作成】frontend/src/components/sheet/Sheet.tsx
 * 生活記録表の A4 横向きシート（W-03 の画面と W-05 の印刷プレビューで共通。F-07）。
 * 寸法は用紙どおり（印刷可能な範囲 277mm × 193.5mm）で、mm と pt で組む。画面では呼び出し側が縮小して表示する。
 * - 24時間グリッド: 日ごとに1行（通常7日）。横軸は 0〜24 時（2時間ごとに太い縦線と数字、1時間ごとに点線）。
 *   同じ時間帯に2つの行動が重なる部分だけ、行を上下2段に分け、その部分の行動内容は先頭の全角1文字（半角は2文字）だけを書く。
 *   強調は赤字・太字。幅が狭い区間は縦書き。7日未満の週は、行を高くして全体の高さを7日のときと同じにする。
 * - 右端の2列: 1日の気分（％の数字だけ）、睡眠/排便（斜線で分け、左上に睡眠時間、右下の排便は空欄）。
 * - 下段: 1日の出来事（日記。左半分）と食事（右半分。朝・昼・間食・夜の順、飲酒は夜の後ろ）、今週の目標・所感、体調グラフ。
 * - 日記・食事の枠と所感の枠は、文字サイズ（pt）を指定できる（W-05 が、1ページに収まるまで段階的に下げる）。
 * - interactive を渡すと、行の日付のクリック、空き時間のドラッグ、区間のクリックを受け付ける（W-03 だけ）。
 * tone="screen"（W-03）: 画面での視認性と操作性を優先し、罫線をやわらかいグレー（stone。W-06 と同じ温かみのある色）にし、行動の区間は
 *   上下に余白のある角丸カード（ホバーで浮き上がる）、選択中の日付の行は淡いティールの背景と左端のアクセントバーにする。
 *   tone="paper"（W-05。既定）: 原紙どおりの忠実なレイアウト（黒に近い罫線、セルいっぱいの区間）。
 * watermark: 未アクティベーションの利用者のプレビュー（W-05）に、中央へ斜めで半透明の大きな「SAMPLE」を重ねる。
 *   操作を邪魔しない（pointer-events: none）。印刷（Ctrl+P を含む）でも消さず、そのまま大きく印刷される。
 * バージョン表記は A4 シートの中には印字しない（設計書 3.6）。
 */
import { useEffect, useRef, useState } from "react";
import type { DayData, WeekData } from "@/types/api";
import { dayOfMonth, md, reiwaHeading, weekdayJa, weekdayOf } from "@/lib/date";
import { planPieces } from "@/lib/segmentLayout";
import { rangeLabel, toMin, toTime } from "@/lib/time";
import { FloatingTip, type TipHandle } from "./FloatingTip";
import { HealthChart } from "./HealthChart";
import { mm, pt } from "@/lib/unit";

export interface SheetInteractive {
  selectedDate: string | null;
  readOnly: boolean;
  /** 日付（行）の選択 */
  onSelectDay: (date: string) => void;
  /** 空き時間のドラッグで範囲を選んだ（分。end は含まない）。画面の座標はポップオーバーの位置決めに使う */
  onDragCreate: (date: string, startMin: number, endMin: number, at: { x: number; y: number }) => void;
  /** 区間のクリック（編集） */
  onEditSegment: (date: string, index: number, at: { x: number; y: number }) => void;
  /** 確定済みの週の編集を試みた（スナックバーで知らせる） */
  onLockedAttempt: () => void;
  /** ドラッグ中の選択範囲の見た目（親が持つ） */
  selection: { date: string; start: number; end: number } | null;
}

/**
 * 画面（tone="screen"。W-03）だけ、時刻の目盛りと行動の文字を少し大きくする（Windows の游ゴシックなどで小さく見えるため）。
 * シートは縮小して表示するので、足す大きさは縮小前の 1.8px（縮小後に約 1〜1.8px）。
 * 印刷・PDF（tone="paper"。W-05）には足さない。
 */
const SCREEN_FONT_GROW = "1.8px";
const grow = (size: string, screen: boolean): string => (screen ? `calc(${size} + ${SCREEN_FONT_GROW})` : size);

/** 色の組。paper は原紙どおり、screen は画面向けのやわらかい色。 */
export type SheetTone = "paper" | "screen";

interface Palette {
  /** 枠の線（目標・日記・食事・所感） */
  box: string;
  /** 行の罫線 */
  line: string;
  /** 2時間ごとの縦線 */
  strong: string;
  /** 1時間ごとの点線 */
  dot: string;
  ink: string;
  sub: string;
  diag: string;
}
const PALETTE: Record<SheetTone, Palette> = {
  paper: { box: "#000", line: "#000", strong: "#000", dot: "#777", ink: "#000", sub: "#6b7280", diag: "#000" },
  screen: { box: "#d6d3d1", line: "#e7e5e4", strong: "#d6d3d1", dot: "#e7e5e4", ink: "#292524", sub: "#78716c", diag: "#d6d3d1" },
};

interface Props {
  tone?: SheetTone;
  /** 「SAMPLE」の透かしを重ねる（未アクティベーションのとき） */
  watermark?: boolean;
  week: WeekData;
  bodyPt?: number;
  notePt?: number;
  goalSlot?: React.ReactNode;
  reflectionSlot?: React.ReactNode;
  interactive?: SheetInteractive;
  /** 日記・食事の枠と所感の枠の DOM（あふれの測定に使う） */
  bodyRef?: React.Ref<HTMLDivElement>;
  noteRef?: React.Ref<HTMLDivElement>;
}

const GRID_W = 225; // 24時間グリッドの幅（mm）
const LABEL_W = 16; // 日付の列
const COL_GAP = 4.6; // グリッドと右端の2列の間の隙間（原紙と同じ）
const COL_MOOD = 15;
const COL_SLEEP = 15;
const RIGHT_L = LABEL_W + GRID_W + COL_GAP; // 右端の2列の左端
const BODY_L = 0; // 下段（目標・日記・食事・所感）の左端（mm）。原紙どおり、日付の列の左端にそろえる
const CHART_L = 202; // 体調グラフの左端（mm）。下段の枠（0〜197）の右に5mm あける（原紙と同じ）

/** 日記の行（日付つき、1日1行）。 */
function diaryLines(days: DayData[]): { key: string; text: string }[] {
  return days
    .filter((d) => d.summary?.diary)
    .map((d) => ({ key: d.date, text: `${md(d.date)}(${weekdayJa(d.date)}): ${d.summary!.diary}` }));
}

/**
 * 食事の行（朝・昼・間・夜の順。飲酒は夜の後ろに添える。空欄の項目は出さない）。
 * 1行に入る文字数を増やすため、見出しは1文字、区切りは半角スペースにする。
 * 日付（11/9 の形）は、どの日にも先頭に付ける（日記がない日でも、何日の食事か分かるように）。
 * 最大入力（合計70文字・日記90文字を7日分）でも、日付つきで2行に収まることを実測で確認した（Q-32）。
 */
function mealLines(days: DayData[]): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  days.forEach((d) => {
    const s = d.summary;
    if (!s) return;
    const parts: string[] = [];
    // 見出しと内容の間に半角「:」を入れる（「朝なし」が「朝」と「なし」に区切れるように。Q-127）
    if (s.breakfast) parts.push(`朝:${s.breakfast}`);
    if (s.lunch) parts.push(`昼:${s.lunch}`);
    if (s.snack) parts.push(`間:${s.snack}`);
    if (s.dinner) parts.push(`夜:${s.dinner}`);
    if (s.alcohol) parts.push(s.alcohol);
    if (parts.length) out.push({ key: d.date, text: `${md(d.date)} ${parts.join(" ")}` });
  });
  return out;
}

export function Sheet({ tone = "paper", watermark = false, week, bodyPt = 9, notePt = 9, goalSlot, reflectionSlot, interactive, bodyRef, noteRef }: Props) {
  const K = PALETTE[tone];
  const screen = tone === "screen";
  const n = week.days.length;
  const rowH = 88.9 / n; // 7日未満の週は行を高くして、全体の高さを7日のときと同じにする
  const diary = diaryLines(week.days);
  const meals = mealLines(week.days);
  // 日記と食事は、日ごとに同じ高さの行にそろえる（日付で対応づける）
  // マウスに付く吹き出し（行動の内容・ドラッグ中の時刻。PC の画面用のシートだけ。Q-114・Q-116）
  const tipRef = useRef<TipHandle>(null);
  const tipOn = !!interactive && screen;
  useEffect(() => {
    if (!tipOn) return;
    const hide = () => tipRef.current?.hide();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, [tipOn]);
  const frameDates = week.days.filter((d) => diary.some((x) => x.key === d.date) || meals.some((x) => x.key === d.date)).map((d) => d.date);

  return (
    <div className="relative bg-white" style={{ width: mm(277), height: mm(193.5), fontSize: pt(9), lineHeight: 1.35, color: K.ink }}>
      {tipOn && <FloatingTip handle={tipRef} />}
      {/* 見出し */}
      <div className="absolute font-bold" style={{ left: mm(LABEL_W + 2), top: mm(0), height: mm(7), fontSize: pt(10), lineHeight: mm(7) }}>
        {reiwaHeading(week.start_date, week.end_date)}
      </div>

      {/* 時刻の目盛り（0〜24 時、2時間ごと） */}
      <div className="absolute" style={{ left: mm(LABEL_W), top: mm(7), width: mm(GRID_W), height: mm(5) }}>
        {Array.from({ length: 13 }, (_, i) => i * 2).map((h) => (
          <span key={h} className="absolute font-bold" style={{ left: `${(h / 24) * 100}%`, transform: "translateX(-50%)", fontSize: grow(pt(7), screen), lineHeight: mm(5) }}>{h}</span>
        ))}
      </div>
      {/* 右の2列の見出し（原紙どおり枠で囲む。下の列とは枠線を共有する） */}
      <div className="absolute border border-b-0 bg-white text-center" style={{ left: mm(RIGHT_L), top: mm(7), width: mm(COL_MOOD), height: mm(5), fontSize: pt(5.5), lineHeight: mm(4.6), borderColor: K.line }}>1日の気分</div>
      <div className="absolute border border-b-0 bg-white text-center" style={{ left: mm(RIGHT_L + COL_MOOD), top: mm(7), width: mm(COL_SLEEP), height: mm(5), fontSize: pt(5.5), lineHeight: mm(4.6), borderColor: K.line }}>睡眠/排便</div>

      {/* 日ごとの行 */}
      <div className="absolute" style={{ left: 0, top: mm(12), width: mm(277), height: mm(88.9) }}>
        {week.days.map((d, i) => (
          <DayRow key={d.date} day={d} top={i * rowH} height={rowH} interactive={interactive} tone={tone} tip={tipRef} />
        ))}
      </div>

      {/* 今週の目標。原紙どおり、吹き出し（約33mm）と目標の枠（約150mm）を別にして、線でつなぐ */}
      <div className="absolute flex items-center justify-center border text-center" style={{ left: mm(BODY_L + 4.5), top: mm(101.9), width: mm(33), height: mm(12), fontSize: pt(7), lineHeight: 1.25, borderColor: K.box, borderRadius: mm(2), background: screen ? "#fafaf9" : undefined }}>
        1日の出来事を<br />1件でまとめましょう。
      </div>
      <div className="absolute border-t" style={{ left: mm(BODY_L + 37.5), top: mm(107.9), width: mm(4.5), borderColor: K.box }} />
      <div className="absolute flex items-center overflow-hidden border px-1" style={{ left: mm(BODY_L + 42), top: mm(101.9), width: mm(150), height: mm(12), fontSize: pt(9), borderColor: K.box, borderRadius: mm(1.5) }}>
        {goalSlot ?? <span className="font-bold">今週の目標: {week.weekly_goal ?? ""}</span>}
      </div>

      {/* 日記（左半分）と食事（右半分）の枠 */}
      <div
        ref={bodyRef}
        className="absolute overflow-hidden border"
        style={{ left: mm(BODY_L), top: mm(114.9), width: mm(197), height: mm(59), borderRadius: mm(5), fontSize: pt(bodyPt), lineHeight: 1.35, borderColor: K.box }}
      >
        <div className="grid h-full" style={{ gridTemplateColumns: `${mm(108)} ${mm(89)}`, gridAutoRows: "min-content", alignContent: "start" }} data-body-grid>
          {frameDates.map((date) => (
            <FrameRow key={date} diary={diary.find((x) => x.key === date)?.text} meal={meals.find((x) => x.key === date)?.text} />
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 border-l" style={{ left: mm(108), borderColor: K.box }} />
      </div>

      {/* 今週の所感。「気がついたことを書き出しましょう」の次の行から書き出す */}
      <div
        ref={noteRef}
        className="absolute flex flex-col overflow-hidden border"
        style={{ left: mm(BODY_L), top: mm(174.9), width: mm(197), height: mm(18.5), borderRadius: mm(2), fontSize: pt(notePt), lineHeight: 1.3, borderColor: K.box }}
      >
        <div className="shrink-0 px-1.5" style={{ fontSize: pt(6), lineHeight: mm(3), color: K.sub }}>気がついたことを書き出しましょう</div>
        <div className="min-h-0 flex-1 px-1.5 break-words whitespace-pre-wrap">{reflectionSlot ?? week.weekly_reflection ?? ""}</div>
      </div>

      {/* 体調グラフ（右下）。原紙に合わせて、枠は約66mm 幅（縦軸の数字を除く）。用紙の下端近くまで広げる */}
      <div className="absolute" style={{ left: mm(CHART_L), top: mm(101.9), width: mm(75) }}>
        <div className="mb-0.5 text-center" style={{ fontSize: pt(7), lineHeight: 1.25 }}>
          朝起きたときの気分の良さ(◯)<br />1日の疲労感の強さ(△)をチェック！
        </div>
        <div style={{ height: mm(80) }}>
          <HealthChart days={week.days} soft={screen} />
        </div>
      </div>

      {/* 「SAMPLE」の透かし（未アクティベーション）。中央に斜め・半透明。印刷でも消さない */}
      {watermark && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true" data-watermark>
          <div
            className="absolute left-1/2 top-1/2 select-none whitespace-nowrap font-black"
            style={{
              transform: "translate(-50%, -50%) rotate(-28deg)",
              fontSize: pt(118),
              letterSpacing: "0.08em",
              lineHeight: 1,
              color: "rgba(220, 38, 38, 0.17)",
            }}
          >
            SAMPLE
          </div>
        </div>
      )}
    </div>
  );
}

/** 日記・食事の枠の1行（左右で同じ高さ）。 */
function FrameRow({ diary, meal }: { diary?: string; meal?: string }) {
  return (
    <>
      <div className="break-words" style={{ minHeight: mm(3.2), padding: `${mm(0.3)} ${mm(2)}` }}>{diary ?? ""}</div>
      <div className="break-words" style={{ minHeight: mm(3.2), padding: `${mm(0.3)} ${mm(2)}` }}>{meal ?? ""}</div>
    </>
  );
}

/** 24時間グリッドの1日分の行。 */
function DayRow({ day, top, height, interactive, tone, tip }: { day: DayData; top: number; height: number; interactive?: SheetInteractive; tone: SheetTone; tip: React.RefObject<TipHandle | null> }) {
  const K = PALETTE[tone];
  const screen = tone === "screen";
  const gridRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  // 吹き出し用: 0.3 秒の待ち時間のタイマー、最後のマウス位置、ドラッグ中に出している文字
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPos = useRef({ x: 0, y: 0 });
  const dragLabel = useRef("");
  const tipEnabled = !!interactive && tone === "screen";
  const clearTipTimer = () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = null;
  };
  const hideTip = () => {
    clearTipTimer();
    dragLabel.current = "";
    tip.current?.hide();
  };
  /** 0.3 秒マウスが止まったら、吹き出しを出す（マウスのときだけ）。 */
  const showTipLater = (lines: () => string[]) => {
    clearTipTimer();
    tipTimer.current = setTimeout(() => tip.current?.show(lastPos.current.x, lastPos.current.y, lines()), 300);
  };
  useEffect(() => () => { if (tipTimer.current) clearTimeout(tipTimer.current); }, []);
  const wd = weekdayOf(day.date);
  const color = wd === 6 ? "#1d4ed8" : wd === 0 ? "#dc2626" : K.ink;
  const pieces = planPieces(day.segments);
  const selected = interactive?.selectedDate === day.date;
  const sel = interactive?.selection?.date === day.date ? interactive.selection : null;

  /** 指の位置から、15分に吸着した分（0〜1440）を求める。 */
  const minuteAt = (clientX: number, round: "floor" | "ceil" = "floor") => {
    const r = gridRef.current!.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const m = ratio * 1440;
    return Math.min(1440, (round === "floor" ? Math.floor(m / 15) : Math.ceil(m / 15)) * 15);
  };

  const canEdit = interactive && !interactive.readOnly;

  return (
    <div className="absolute flex" style={{ top: mm(top), height: mm(height), width: mm(277) }}>
      {/* 日付と曜日 */}
      <button
        type="button"
        disabled={!interactive}
        onClick={() => interactive?.onSelectDay(day.date)}
        aria-label={`${md(day.date)}の記録を開く`}
        className={`relative flex shrink-0 items-center justify-center border font-bold ${
          selected ? (screen ? "bg-teal-50/70" : "bg-brand-100") : "bg-white"
        } ${interactive ? (screen ? "cursor-pointer hover:bg-stone-50" : "cursor-pointer hover:bg-brand-50") : "cursor-default"}`}
        style={{ width: mm(LABEL_W), height: mm(height), fontSize: pt(8), color, borderColor: K.line }}
      >
        {/* 選択中の行: 左端の太いアクセントバー（右の日パネルの見出しと同じ色） */}
        {screen && selected && <span className="absolute inset-y-0 left-0 w-1 bg-teal-deep" aria-hidden="true" />}
        {dayOfMonth(day.date)} 日({weekdayJa(day.date)})
      </button>

      {/* 24時間グリッド */}
      <div
        ref={gridRef}
        className={`relative border-y ${selected ? (screen ? "bg-teal-50/70" : "bg-brand-50") : "bg-white"}`}
        style={{ borderColor: K.line, width: mm(GRID_W), height: mm(height), touchAction: canEdit ? "none" : undefined, cursor: canEdit ? "crosshair" : interactive?.readOnly ? "not-allowed" : undefined }}
        onPointerDown={(e) => {
          hideTip();
          if (interactive?.readOnly) {
            interactive.onLockedAttempt();
            return;
          }
          if (!canEdit) return;
          if ((e.target as HTMLElement).closest("[data-piece]")) return;
          interactive!.onSelectDay(day.date);
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          dragStart.current = minuteAt(e.clientX, "floor");
          setDragging(true);
          interactive!.onDragCreate(day.date, dragStart.current, Math.min(1440, dragStart.current + 15), { x: -1, y: -1 });
        }}
        onPointerMove={(e) => {
          const mouse = tipEnabled && e.pointerType === "mouse";
          lastPos.current = { x: e.clientX, y: e.clientY };
          if (dragStart.current === null) {
            if (canEdit) setHover(minuteAt(e.clientX));
            // 空き領域で 0.3 秒止まったら、指している 15 分の枠の開始時刻を薄く出す（動かすと消える。行動の上では出さない）
            // 行動の上では、その枠の吹き出し（onPointerEnter）に任せ、ここでは何もしない（同じタイマーを使うため）
            if (mouse && canEdit && !(e.target as HTMLElement).closest("[data-piece]")) {
              tip.current?.hide();
              const m = minuteAt(e.clientX);
              showTipLater(() => [toTime(m)]);
            }
            return;
          }
          const a = dragStart.current;
          const b = minuteAt(e.clientX, "floor");
          const lo = Math.min(a, b);
          const hi = Math.min(1440, Math.max(a, b) + 15);
          interactive!.onDragCreate(day.date, lo, hi, { x: -1, y: -1 });
          // ドラッグ中: 選択中の範囲と所要時間をマウスに付ける（15 分が変わったときだけ文字を書き換え、あとは位置だけ動かす）
          if (mouse) {
            const label = rangeLabel(lo, hi);
            if (label !== dragLabel.current) {
              dragLabel.current = label;
              tip.current?.show(e.clientX, e.clientY, [label]);
            } else tip.current?.move(e.clientX, e.clientY);
          }
        }}
        onPointerLeave={() => { setHover(null); if (dragStart.current === null) hideTip(); }}
        onPointerUp={(e) => {
          if (dragStart.current === null) return;
          const a = dragStart.current;
          const b = minuteAt(e.clientX, "floor");
          dragStart.current = null;
          setDragging(false);
          hideTip();
          // 確定: 親へ「確定の合図」として座標つきで渡す
          interactive!.onDragCreate(day.date, Math.min(a, b), Math.min(1440, Math.max(a, b) + 15), { x: e.clientX, y: e.clientY });
        }}
      >
        {/* 1時間ごとの点線、2時間ごとの太い縦線 */}
        {Array.from({ length: 25 }, (_, h) => (
          <div
            key={h}
            className="absolute inset-y-0"
            style={{
              left: `${(h / 24) * 100}%`,
              // Safari の印刷は 1px 未満の線を描かないため、最低 1px にする（iPhone で1時間ごとの点線が消えるのを防ぐ）
              borderLeft: h % 2 === 0 ? `max(1px, ${mm(screen ? 0.3 : 0.25)}) solid ${K.strong}` : `max(1px, ${mm(0.2)}) dotted ${K.dot}`,
              opacity: h === 0 || h === 24 ? 0 : 1,
            }}
          />
        ))}
        {/* 区間 */}
        {pieces.map((p) => {
          const wMm = ((p.endMin - p.startMin) / 60) * (GRID_W / 24);
          const narrow = wMm < 6.5 && p.lane === "full";
          const hl = p.segment.is_highlight;
          const edge = hl ? "#fecaca" : p.segment.is_sleep ? "var(--color-brand-200)" : "#d6d3d1";
          return (
            <button
              key={p.key}
              type="button"
              data-piece
              onPointerMove={(e) => {
                lastPos.current = { x: e.clientX, y: e.clientY };
                tip.current?.move(e.clientX, e.clientY);
              }}
              disabled={!interactive}
              aria-label={`${p.segment.start}から${p.segment.end} ${p.segment.content}`}
              onClick={(e) => { hideTip(); if (interactive?.readOnly) interactive.onLockedAttempt(); else interactive?.onEditSegment(day.date, p.index, { x: e.clientX, y: e.clientY }); }}
              onPointerEnter={(e) => {
                // 行動の枠にマウスを載せて 0.3 秒たったら、時間・所要時間・内容の全文を出す（マウスのみ。確定済みの週でも出す。Q-114）
                if (!tipEnabled || e.pointerType !== "mouse" || dragStart.current !== null) return;
                tip.current?.hide();
                lastPos.current = { x: e.clientX, y: e.clientY };
                const seg = p.segment;
                showTipLater(() => [
                  rangeLabel(toMin(seg.start), toMin(seg.end)),
                  seg.content,
                  ...(seg.is_sleep && seg.content !== "睡眠" ? ["（睡眠）"] : []),
                  ...(seg.is_highlight ? ["（強調）"] : []),
                ]);
              }}
              onPointerLeave={() => hideTip()}
              className={`absolute flex items-center justify-center overflow-hidden border text-center ${
                screen ? "rounded-lg shadow-xs transition-all duration-150 hover:z-10 hover:-translate-y-px hover:shadow-md" : ""
              }`}
              style={{
                ...(screen
                  ? {
                      // 上下に少し余白を持たせた角丸カード
                      left: `calc(${(p.startMin / 1440) * 100}% + 2px)`,
                      width: `calc(${((p.endMin - p.startMin) / 1440) * 100}% - 4px)`,
                      top: p.lane === "bottom" ? "calc(50% + 1px)" : p.lane === "top" ? "2px" : "4px",
                      height: p.lane === "full" ? "calc(100% - 8px)" : "calc(50% - 3px)",
                      // W-06 のカードと同じ配色: 睡眠は淡いブルーグレー（brand-50）、ほかは白、強調は淡い赤
                      background: hl ? "#fef2f2" : p.segment.is_sleep ? "var(--color-brand-50)" : "#ffffff",
                      // 一括指定（borderColor）と個別指定（borderLeft）を混ぜると、再描画で枠の色が崩れることがあるので、辺ごとに指定する
                      borderTopColor: edge,
                      borderRightColor: edge,
                      borderBottomColor: edge,
                      borderLeftColor: hl ? "#ef4444" : edge,
                      // 強調は、淡い赤の背景＋赤のアクセント枠線（左端を太く）
                      borderLeftWidth: hl ? "3px" : undefined,
                      color: hl ? "#b91c1c" : "#1c1917",
                    }
                  : {
                      left: `${(p.startMin / 1440) * 100}%`,
                      width: `${((p.endMin - p.startMin) / 1440) * 100}%`,
                      top: p.lane === "bottom" ? "50%" : "0",
                      height: p.lane === "full" ? "100%" : "50%",
                      background: hl ? "#fee2e2" : p.segment.is_sleep ? "#dbeafe" : "#e8f0fe",
                      borderColor: hl ? "#f87171" : "#7c8fb8",
                      color: hl ? "#dc2626" : "#111",
                    }),
                fontWeight: hl ? 700 : screen ? 500 : 400,
                fontSize: grow(p.lane === "full" ? pt(7.5) : pt(6), screen),
                lineHeight: 1.1,
                writingMode: narrow ? "vertical-rl" : undefined,
                cursor: canEdit ? "pointer" : interactive?.readOnly ? "not-allowed" : "default",
              }}
            >
              {screen && p.segment.is_sleep && p.text && !narrow && p.lane === "full" && wMm >= 14 ? `🌙 ${p.text}` : p.text}
            </button>
          );
        })}
        {/* ドラッグ中の選択範囲、ホバー位置 */}
        {sel && (
          <div className="pointer-events-none absolute inset-y-0 border-2 border-brand-600 bg-brand-500/25" style={{ left: `${(sel.start / 1440) * 100}%`, width: `${((sel.end - sel.start) / 1440) * 100}%` }} />
        )}
        {hover !== null && !sel && !dragging && (
          <div className="pointer-events-none absolute inset-y-0 bg-brand-500/15" style={{ left: `${(hover / 1440) * 100}%`, width: `${(15 / 1440) * 100}%` }} />
        )}
      </div>

      {/* グリッドと右端の2列の間の隙間 */}
      <div className="shrink-0" style={{ width: mm(COL_GAP), height: mm(height) }} aria-hidden="true" />

      {/* 右端の2列 */}
      <div className="flex items-center justify-center border bg-white" style={{ width: mm(COL_MOOD), height: mm(height), fontSize: pt(8), borderColor: K.line }}>
        {day.summary?.day_mood != null ? `${day.summary.day_mood}%` : ""}
      </div>
      <div className="relative border bg-white" style={{ width: mm(COL_SLEEP), height: mm(height), borderColor: K.line }}>
        {/* 睡眠（左上）と排便（右下）を分ける斜線。左下から右上へ */}
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="100" x2="100" y2="0" stroke={K.diag} strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute left-1 top-0.5" style={{ fontSize: Math.abs(day.sleep_hours) >= 10 ? pt(6.5) : pt(8) }}>
          {day.sleep_hours > 0 ? day.sleep_hours.toFixed(1) : ""}
        </span>
      </div>
    </div>
  );
}
