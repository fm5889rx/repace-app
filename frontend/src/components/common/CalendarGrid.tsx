"use client";

/**
 * 【新規作成】frontend/src/components/common/CalendarGrid.tsx
 * 月カレンダーの本体（日付を選ぶ部品）。ポップアップ（CalendarModal。W-03・W-05・W-06）と、
 * 画面に直接置くカレンダー（W-04）の両方で使う共通の部品。
 * - min より前・max より後・enabledDates にない日は無効表示（グレー）で、選べない。
 * - 月の移動は min / max の月まで。キーボードは、矢印で前後の日・上下で前後の週へ移り、Enter・Space で選ぶ。
 */
import { useEffect, useRef, useState } from "react";
import { addDays, dayOfMonth, monthMatrix, parseDate } from "@/lib/date";

interface Props {
  selected: string | null;
  /** 選べる最初の日（これより前は無効表示） */
  min?: string;
  /** 選べる最後の日（これより後は無効表示） */
  max?: string;
  /** 指定すると、この中の日付だけを選べる（コピー元の選択。F-13） */
  enabledDates?: Set<string>;
  /** 最初に表示する月の日付（未指定なら selected、なければ min、なければ今月） */
  initialMonth?: string;
  onSelect: (date: string) => void;
  /** 表示する月が変わったとき（最初の表示も含む）に、"YYYY-MM" で知らせる（月ごとに記録のある日を取得するため） */
  onMonthChange?: (month: string) => void;
}

const HEAD = ["日", "月", "火", "水", "木", "金", "土"];

export function CalendarGrid({ selected, min, max, enabledDates, initialMonth, onSelect, onMonthChange }: Props) {
  const base = parseDate(selected ?? initialMonth ?? min ?? max ?? "2026-01-01");
  const [ym, setYm] = useState({ y: base.getUTCFullYear(), m: base.getUTCMonth() + 1 });
  const gridRef = useRef<HTMLDivElement>(null);
  const rows = monthMatrix(ym.y, ym.m);
  const monthCb = useRef(onMonthChange);
  useEffect(() => {
    monthCb.current = onMonthChange;
  });
  useEffect(() => {
    monthCb.current?.(`${ym.y}-${String(ym.m).padStart(2, "0")}`);
  }, [ym]);

  const move = (n: number) => {
    const d = new Date(Date.UTC(ym.y, ym.m - 1 + n, 1, 12));
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };
  const key = (y: number, m: number) => y * 12 + m;
  const canPrev = min === undefined || key(ym.y, ym.m) > key(parseDate(min).getUTCFullYear(), parseDate(min).getUTCMonth() + 1);
  const canNext = max === undefined || key(ym.y, ym.m) < key(parseDate(max).getUTCFullYear(), parseDate(max).getUTCMonth() + 1);
  const isDisabled = (d: string) =>
    (min !== undefined && d < min) || (max !== undefined && d > max) || (enabledDates !== undefined && !enabledDates.has(d));

  /** 矢印キーで、選べる日へフォーカスを移す（表示中の月の中だけ） */
  const onKeyDown = (e: React.KeyboardEvent, d: string) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const target = addDays(d, step);
    const el = gridRef.current?.querySelector<HTMLButtonElement>(`button[data-date="${target}"]`);
    if (el && !el.disabled) el.focus();
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="前の月" disabled={!canPrev} onClick={() => move(-1)} className="min-h-11 min-w-11 rounded-lg text-lg hover:bg-brand-50 disabled:opacity-30">‹</button>
        <div className="text-sm font-bold">{ym.y}年 {ym.m}月</div>
        <button type="button" aria-label="次の月" disabled={!canNext} onClick={() => move(1)} className="min-h-11 min-w-11 rounded-lg text-lg hover:bg-brand-50 disabled:opacity-30">›</button>
      </div>
      <div ref={gridRef} className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {HEAD.map((h, i) => (
          <div key={h} className={`py-1 ${i === 0 ? "text-red-600" : i === 6 ? "text-blue-700" : "text-muted"}`}>{h}</div>
        ))}
        {rows.flat().map((d, i) =>
          d === null ? (
            <div key={`b${i}`} />
          ) : (
            <button
              key={d}
              type="button"
              data-date={d}
              disabled={isDisabled(d)}
              aria-label={`${d}`}
              aria-current={d === selected ? "date" : undefined}
              onClick={() => onSelect(d)}
              onKeyDown={(e) => onKeyDown(e, d)}
              className={`mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm leading-none ${
                d === selected ? "bg-teal-deep font-bold text-white" : "hover:bg-brand-50"
              } disabled:bg-gray-100 disabled:text-gray-400 disabled:hover:bg-gray-100`}
            >
              {dayOfMonth(d)}
              {enabledDates?.has(d) && <span aria-hidden="true" className={`mx-auto block h-1 w-1 rounded-full ${d === selected ? "bg-white" : "bg-brand-600"}`} />}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
