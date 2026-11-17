"use client";

/**
 * 【新規作成】frontend/src/components/common/CalendarModal.tsx
 * カレンダーのポップアップ（週のジャンプ。W-03・W-06・W-05 で共通）。
 * 今日を含む週の最終日より先の日付は選べない（未来の週へは進めない）。確定済みの過去の週も選べる。
 * 本体の月カレンダーは CalendarGrid（W-04 と共通）。
 * 「他の日からコピー」（F-13）では、enabledDates（行動が1件以上ある日）だけを選べるピッカーとして使う
 * （選べる日には下に点を付け、title・note で文言を差し替える）。
 */
import { CalendarGrid } from "./CalendarGrid";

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
  /** 表示する月が変わったとき（"YYYY-MM"） */
  onMonthChange?: (month: string) => void;
}

export function CalendarModal({ open, selected, max, onSelect, onClose, enabledDates, onMonthChange, title = "週を選ぶカレンダー", note = "今日を含む週までの日付を選べます。" }: Props) {
  if (!open) return null;
  return (
    <div className="rp-no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-xs rounded-2xl bg-surface p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <CalendarGrid selected={selected} max={max} enabledDates={enabledDates} onSelect={onSelect} onMonthChange={onMonthChange} />
        <p className="mt-2 text-xs text-muted">{note}</p>
        <button type="button" onClick={onClose} className="mt-3 min-h-11 w-full rounded-xl border border-line text-sm hover:bg-brand-50">閉じる</button>
      </div>
    </div>
  );
}
