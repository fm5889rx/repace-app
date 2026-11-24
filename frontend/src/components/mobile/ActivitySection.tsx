"use client";

/**
 * 【新規作成】frontend/src/components/mobile/ActivitySection.tsx
 * W-06 の行動の領域（F-03 の 2.2）。アコーディオンで開閉でき、その日の行動を時系列のカード型リストで並べる。
 * - 未入力の時間帯（隙間）に「＋」ボタン、最後尾に「行動を追加」ボタン。
 * - 「＋」・「行動を追加」・既存のカードのタップで、その位置のすぐ下にインラインフォームが開く（追加と編集は同じ）。
 * - フォームが開いている間は、親（MobileApp）が横スワイプと日の矢印を無効にする（onFormOpenChange）。
 * - 時間帯は text-sm の太字・濃色・等幅数字、行動名は text-base にして読みやすくする（Ver.1.1.0・Q-120）。
 * - 睡眠は睡眠と分かる表示、強調は赤字・太字。重なる区間は開始が早い順に並べる（2段にはしない）。
 * - 確定済みの週では、カードをタップできない（読み取り専用）。
 */
import { useRef, useState } from "react";
import type { Segment } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { ActivityForm } from "@/components/common/ActivityForm";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { CopyFromDay } from "@/components/common/CopyFromDay";
import { defaultEnd, defaultStart, sortSegments, toMin, toTime } from "@/lib/time";

interface Props {
  date: string;
  segments: Segment[];
  sleepHours: number;
  readOnly: boolean;
  /** フォームを開いているか、未保存の変更があるか（親が横スワイプのロックと移動の確認に使う） */
  onFormChange: (open: boolean, dirty: boolean) => void;
}

type Editing = { kind: "add"; anchor: string; start: string } | { kind: "edit"; index: number } | null;

export function ActivitySection({ date, segments, sleepHours, readOnly, onFormChange }: Props) {
  const { saveSegments, notify, notifyLocked } = useAppStore();
  const [open, setOpen] = useState(true);
  const [editing, setEditing] = useState<Editing>(null);
  const [dirty, setDirty] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  const sorted = sortSegments(segments);

  // フォームを閉じたあとに届く「変更なし」の通知で、開いている状態に戻さないよう、最新の状態を ref でも持つ
  const editingRef = useRef<Editing>(null);
  const changeEditing = (e: Editing) => {
    editingRef.current = e;
    setEditing(e);
    setDirty(false);
    onFormChange(e !== null, false);
  };
  const handleDirty = (d: boolean) => {
    if (editingRef.current === null) return;
    setDirty(d);
    onFormChange(true, d);
  };

  const form = (key: string) => {
    if (!editing) return null;
    const shared = {
      variant: "drum" as const,
      shortcutCount: 6,
      daySegments: sorted,
      onCancel: () => changeEditing(null),
      onDirtyChange: handleDirty,
    };
    if (editing.kind === "add" && editing.anchor === key) {
      const s = editing.start;
      return (
        <ActivityForm
          key={`add-${key}`}
          mode="add"
          initial={{ start: s, end: defaultEnd(s), content: "", is_sleep: false, is_highlight: false }}
          onSave={(next) => { if (saveSegments(date, next)) notify("保存しました"); changeEditing(null); }}
          {...shared}
        />
      );
    }
    if (editing.kind === "edit" && `edit-${editing.index}` === key) {
      return (
        <ActivityForm
          key={`edit-${editing.index}`}
          mode="edit"
          editIndex={editing.index}
          initial={sorted[editing.index]}
          onSave={(next) => { if (saveSegments(date, next)) notify("保存しました"); changeEditing(null); }}
          onDelete={() => setDeleting(editing.index)}
          {...shared}
        />
      );
    }
    return null;
  };

  /** 時刻順に、カードと隙間（未入力の時間帯）を並べた行の一覧。 */
  type Row = { type: "gap"; start: number; end: number } | { type: "card"; seg: Segment; index: number };
  const rows: Row[] = [];
  {
    let cursor = 0;
    sorted.forEach((s, index) => {
      const a = toMin(s.start);
      if (a > cursor) rows.push({ type: "gap", start: cursor, end: a });
      rows.push({ type: "card", seg: s, index });
      cursor = Math.max(cursor, toMin(s.end));
    });
    if (cursor < 1440) rows.push({ type: "gap", start: cursor, end: 1440 });
  }

  const gapRow = (g: { start: number; end: number }) => (
    <div key={`gap-${g.start}`}>
      {!(editing?.kind === "add" && editing.anchor === `gap-${g.start}`) && (
        <div className="flex min-h-11 items-center justify-between rounded-xl border border-dashed border-warm-200 bg-warm-50 px-3 text-sm font-semibold tabular-nums text-ink">
          <span>未入力 {toTime(g.start)}〜{toTime(g.end)}</span>
          {!readOnly && (
            <button
              type="button"
              aria-label={`${toTime(g.start)}から${toTime(g.end)}に行動を追加`}
              onClick={() => changeEditing({ kind: "add", anchor: `gap-${g.start}`, start: toTime(g.start) })}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-600 bg-surface text-lg text-brand-700"
            >＋</button>
          )}
        </div>
      )}
      {form(`gap-${g.start}`)}
    </div>
  );

  return (
    <section aria-label="行動" className="border-y border-line-soft bg-surface">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-12 w-full items-center justify-between px-4 text-left"
        >
          <span className="text-sm font-bold">行動　<span className="font-normal text-muted">睡眠 {sleepHours.toFixed(1)} 時間</span></span>
          <span aria-hidden="true" className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
      </h2>
      {open && (
        <div className="space-y-2 px-4 pb-4">
          {rows.map((r) => {
            if (r.type === "gap") return gapRow(r);
            const s = r.seg;
            const editingThis = editing?.kind === "edit" && editing.index === r.index;
            return (
              <div key={`${s.start}-${s.end}-${r.index}`} className="space-y-2">
                {!editingThis && (
                  <button
                    type="button"
                    onClick={() => (readOnly ? notifyLocked() : changeEditing({ kind: "edit", index: r.index }))}
                    className={`block min-h-14 w-full rounded-xl border px-3 py-2 text-left ${
                      s.is_highlight ? "border-red-200 bg-red-50" : s.is_sleep ? "border-brand-200 bg-brand-50" : "border-line bg-surface"
                    } ${readOnly ? "cursor-not-allowed" : ""}`}
                  >
                    <div className={`text-sm font-semibold tabular-nums ${s.is_highlight ? "font-bold text-red-700" : "text-brand-700"}`}>{s.start}〜{s.end}</div>
                    <div className={`text-base ${s.is_highlight ? "font-bold text-red-700" : ""}`}>
                      {s.is_sleep && <span aria-hidden="true">🌙 </span>}
                      {s.content}
                      {s.is_highlight && <span className="ml-1 text-[10px]">（強調）</span>}
                    </div>
                  </button>
                )}
                {form(`edit-${r.index}`)}
              </div>
            );
          })}
          {!readOnly && !(editing?.kind === "add" && editing.anchor === "tail") && (
            <button
              type="button"
              onClick={() => changeEditing({ kind: "add", anchor: "tail", start: defaultStart(sorted) })}
              className="min-h-12 w-full rounded-xl border border-line bg-surface text-sm font-bold text-ink hover:bg-brand-50"
            >
              ＋ 行動を追加
            </button>
          )}
          {form("tail")}
          <CopyFromDay date={date} existingCount={segments.length} readOnly={readOnly} disabled={editing !== null} />
          {readOnly && <p className="text-xs text-muted">確定済みの週のため、変更できません（閲覧と印刷のみ）。</p>}
        </div>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="この行動を削除しますか？"
        confirmLabel="削除する"
        danger
        onConfirm={() => {
          if (deleting !== null) {
            saveSegments(date, sorted.filter((_, i) => i !== deleting));
            notify("保存しました");
          }
          setDeleting(null);
          changeEditing(null);
        }}
        onCancel={() => setDeleting(null)}
      />
      {dirty && <span className="sr-only" role="status">未保存の変更があります</span>}
    </section>
  );
}
