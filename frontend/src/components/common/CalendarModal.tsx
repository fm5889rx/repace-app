"use client";

/**
 * 【新規作成】frontend/src/components/common/CalendarModal.tsx
 * カレンダーのポップアップ（週のジャンプ。W-03・W-06・W-05 で共通）。
 * 今日を含む週の最終日より先の日付は選べない（未来の週へは進めない）。確定済みの過去の週も選べる。
 * 「他の日からコピー」（F-13）では、enabledDates（行動が1件以上ある日）だけを選べるピッカーとして使う
 * （選べる日には下に点を付け、title・note で文言を差し替える）。
 */
import { useState } from "react";
import { dayOfMonth, monthMatrix, parseDate } from "@/lib/date";

interface Props {
  open: boolean;
  selected: string;
  max: string; // 選べる最後の日（今日を含む週の最終日）
  onSelect: (date: string) => void;
  onClose: () => void;
  /** 指定すると、この中の日付だけを選べる（コピー元の選択。F-13） */
  enabledDates?: Set<string>;
  title?: string;
  note?: string;
}

const HEAD = ["日", "月", "火", "水", "木", "金", "土"];

export function CalendarModal({ open, selected, max, onSelect, onClose, enabledDates, title = "週を選ぶカレンダー", note = "今日を含む週までの日付を選べます。" }: Props) {
  const sel = parseDate(selected);
  const [ym, setYm] = useState({ y: sel.getUTCFullYear(), m: sel.getUTCMonth() + 1 });
  if (!open) return null;
  const rows = monthMatrix(ym.y, ym.m);
  const move = (n: number) => {
    const d = new Date(Date.UTC(ym.y, ym.m - 1 + n, 1, 12));
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };
  const maxD = parseDate(max);
  const canNext = ym.y < maxD.getUTCFullYear() || (ym.y === maxD.getUTCFullYear() && ym.m < maxD.getUTCMonth() + 1);
  return (
    <div className="rp-no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-xs rounded-2xl bg-surface p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="前の月" onClick={() => move(-1)} className="min-h-11 min-w-11 rounded-lg text-lg hover:bg-brand-50">‹</button>
          <div className="text-sm font-bold">{ym.y}年 {ym.m}月</div>
          <button type="button" aria-label="次の月" disabled={!canNext} onClick={() => move(1)} className="min-h-11 min-w-11 rounded-lg text-lg hover:bg-brand-50 disabled:opacity-30">›</button>
        </div>
        <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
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
                disabled={d > max || (enabledDates !== undefined && !enabledDates.has(d))}
                aria-label={`${d}`}
                aria-current={d === selected ? "date" : undefined}
                onClick={() => onSelect(d)}
                className={`mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm leading-none ${
                  d === selected ? "bg-brand-600 font-bold text-white" : "hover:bg-brand-50"
                } disabled:text-gray-300 disabled:hover:bg-transparent`}
              >
                {dayOfMonth(d)}
                {enabledDates?.has(d) && <span aria-hidden="true" className={`mx-auto block h-1 w-1 rounded-full ${d === selected ? "bg-white" : "bg-brand-600"}`} />}
              </button>
            ),
          )}
        </div>
        <p className="mt-2 text-xs text-muted">{note}</p>
        <button type="button" onClick={onClose} className="mt-3 min-h-11 w-full rounded-xl border border-line text-sm hover:bg-brand-50">閉じる</button>
      </div>
    </div>
  );
}
