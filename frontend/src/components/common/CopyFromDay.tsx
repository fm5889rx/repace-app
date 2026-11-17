"use client";

/**
 * 【新規作成】frontend/src/components/common/CopyFromDay.tsx
 * 「他の日からコピー」ボタン（F-13。W-03 の日パネルと W-06 の行動セクションで共通）。
 * 押すとカレンダーのピッカーが開き、行動が1件以上ある日だけを選べる。選んだ日の行動を、表示中の日へコピーする。
 * 表示中の日にすでに行動があるときは、先に「置き換えてコピーしますか？」と確認する。確定済みの週では出さない。
 */
import { useCallback, useState } from "react";
import { useAppStore } from "@/store/AppStore";
import { CalendarModal } from "@/components/common/CalendarModal";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { addDays, md } from "@/lib/date";
import { weekStartOf } from "@/lib/date";

interface Props {
  /** コピー先（表示中の日） */
  date: string;
  /** コピー先にすでにある行動の件数 */
  existingCount: number;
  readOnly: boolean;
  /** 日パネル（PC）用の小さい見た目 */
  compact?: boolean;
  /** 行動のフォームを開いている間は押せない（編集中の位置がずれないように） */
  disabled?: boolean;
}

export function CopyFromDay({ date, existingCount, readOnly, compact, disabled }: Props) {
  const { user, today, fetchRecordedDays, copyActivities, notify } = useAppStore();
  const [picker, setPicker] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  // 行動のある日（R-08）。カレンダーに表示した月ごとに取得して、ためていく
  const [recorded, setRecorded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const loadMonth = useCallback(
    (month: string) => {
      void fetchRecordedDays(month).then((dates) => setRecorded((prev) => new Set([...prev, ...dates])));
    },
    [fetchRecordedDays],
  );
  if (readOnly) return null;

  const max = addDays(weekStartOf(today, user?.week_start_day ?? 1), 6);
  const enabled = new Set([...recorded].filter((d) => d !== date));

  const run = async (src: string) => {
    setFrom(null);
    if (busy) return;
    setBusy(true);
    if (await copyActivities(src, date)) notify(`${md(src)} の行動をコピーしました`);
    setBusy(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => setPicker(true)}
        className={`border border-brand-600 bg-surface text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-transparent ${compact ? "min-h-10 rounded-lg px-3 text-xs" : "min-h-12 w-full rounded-xl text-sm font-bold"}`}
      >
        他の日からコピー
      </button>
      <CalendarModal
        open={picker}
        selected={date}
        max={max}
        enabledDates={enabled}
        title="コピーする日を選ぶカレンダー"
        onMonthChange={loadMonth}
        note={enabled.size === 0 ? "コピーできる日（行動が入力されている日）がまだありません。" : "点のある日（行動が入力されている日）を選べます。"}
        onSelect={(d) => {
          setPicker(false);
          if (existingCount > 0) setFrom(d);
          else void run(d);
        }}
        onClose={() => setPicker(false)}
      />
      <ConfirmDialog
        open={from !== null}
        title="すでに入力されている行動を置き換えてコピーしますか？"
        message={from ? <p>{md(date)} の行動は、{md(from)} の行動に置き換わります。</p> : undefined}
        confirmLabel="置き換える"
        cancelLabel="やめる"
        onConfirm={() => { if (from) void run(from); }}
        onCancel={() => setFrom(null)}
      />
    </>
  );
}
