"use client";

/**
 * 【新規作成】frontend/src/components/common/ActivityForm.tsx
 * 行動の入力フォーム（追加と編集で同じデザイン。F-03）。スマホ（W-06）はインライン、PC（W-03）はポップオーバーの中に置く。
 * - 開始/終了時刻: スマホはドラムロール、PC は15分刻みのプルダウン。終了の初期値は開始の15分後。
 *   開始を変えても終了は動かさない（終了が開始以前になるときだけ、開始の15分後に直す）。
 * - クイックタグ: 睡眠を先頭に固定し、残りは利用回数の多い順。ショートカットはスマホ6件・PC8件で、超える分は「…」の一覧から選ぶ。
 * - 「整理」: 各タグに「×」が付き、確認のうえで選択肢を削除できる（睡眠は削除できない。過去の記録は変わらない）。
 * - 同じ時間帯に重ねられるのは2つまで（3つ目はエラーを出して保存しない）。強調（赤字・太字）を付けられる。
 * 保存・削除の実処理（ストアの更新と「保存しました」）は呼び出し側が行う。入力の変更があるかを親へ伝える（未保存の確認用）。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Segment } from "@/types/api";
import type { ActivityPreset } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { DrumRoll } from "@/components/common/DrumRoll";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { START_OPTIONS, defaultEnd, endOptionsAfter, exceedsOverlapLimit, toMin } from "@/lib/time";

interface Props {
  mode: "add" | "edit";
  initial: Segment;
  /** その日の全区間（重なりの検査用） */
  daySegments: Segment[];
  /** 編集のとき、置き換える区間の添字 */
  editIndex?: number;
  variant: "drum" | "select";
  /** true のとき、外枠と背景を付けない（ポップオーバーなど、外側の枠に載せるとき） */
  plain?: boolean;
  shortcutCount: number;
  onSave: (segments: Segment[]) => void;
  onDelete?: () => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

/** 睡眠を先頭に固定し、残りは利用回数の多い順（同数は元の順）。 */
export function sortPresets(presets: ActivityPreset[]): ActivityPreset[] {
  return [...presets]
    .map((p, i) => ({ p, i }))
    .sort((a, b) => Number(b.p.is_sleep) - Number(a.p.is_sleep) || b.p.use_count - a.p.use_count || a.i - b.i)
    .map((x) => x.p);
}

export function ActivityForm({ mode, initial, daySegments, editIndex, variant, plain, shortcutCount, onSave, onDelete, onCancel, onDirtyChange }: Props) {
  const { presets, deletePreset, notify } = useAppStore();
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [content, setContent] = useState(initial.content);
  const [isSleep, setIsSleep] = useState(initial.is_sleep);
  const [highlight, setHighlight] = useState(initial.is_highlight);
  const [error, setError] = useState<string | null>(null);
  const [organize, setOrganize] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; label: string } | null>(null);

  const sorted = useMemo(() => sortPresets(presets), [presets]);
  const shortcuts = sorted.slice(0, shortcutCount);
  const more = sorted.slice(shortcutCount);
  const endItems = useMemo(() => endOptionsAfter(start).map((t) => ({ value: t, label: t })), [start]);
  const startItems = useMemo(() => START_OPTIONS.map((t) => ({ value: t, label: t })), []);

  const dirty = start !== initial.start || end !== initial.end || content !== initial.content || isSleep !== initial.is_sleep || highlight !== initial.is_highlight;
  // 親の関数は ref で持ち、dirty が変わったときだけ伝える（毎回作り直される関数で無限に再描画しない）
  const dirtyCb = useRef(onDirtyChange);
  useEffect(() => {
    dirtyCb.current = onDirtyChange;
  });
  useEffect(() => {
    dirtyCb.current?.(dirty);
  }, [dirty]);
  useEffect(() => () => dirtyCb.current?.(false), []);

  /** 開始を変える。終了は動かさないが、開始以前になるときだけ開始の15分後にする。 */
  const changeStart = (s: string) => {
    setStart(s);
    if (toMin(end) <= toMin(s)) setEnd(defaultEnd(s));
    setError(null);
  };

  const pick = (p: ActivityPreset) => {
    setContent(p.label);
    setIsSleep(p.is_sleep);
    setError(null);
  };

  const save = () => {
    if (!content.trim()) {
      setError("行動内容を入力してください。");
      return;
    }
    const seg: Segment = { start, end, content: content.trim(), is_sleep: isSleep, is_highlight: highlight };
    const next = mode === "edit" && editIndex !== undefined
      ? daySegments.map((s, i) => (i === editIndex ? seg : s))
      : [...daySegments, seg];
    if (exceedsOverlapLimit(next)) {
      setError("同じ時間帯に重ねられる行動は2つまでです。時間をずらすか、どちらかを削除してください。");
      return;
    }
    onSave(next);
  };

  const timeSelect = (label: string, value: string, items: string[], onChange: (v: string) => void) => (
    <label className="block flex-1">
      <span className="mb-1 block text-xs font-bold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-10 w-full rounded-md border border-gray-400 bg-surface px-2 text-sm">
        {items.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </label>
  );

  return (
    <div className={plain ? "p-3" : "rounded-xl border-2 border-brand-500 bg-brand-50/60 p-3"} data-no-swipe role="group" aria-label={mode === "add" ? "行動を追加" : "行動を編集"}>
      <div className="mb-2 text-sm font-bold text-brand-700">{mode === "add" ? "行動を追加" : "行動を編集"}</div>

      {variant === "drum" ? (
        <div className="mb-3 grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 text-xs font-bold">開始時刻</div>
            <DrumRoll ariaLabel="開始時刻" items={startItems} value={start} settleMs={250} onCommit={changeStart} />
          </div>
          <div>
            <div className="mb-1 text-xs font-bold">終了時刻</div>
            <DrumRoll ariaLabel="終了時刻" items={endItems} value={end} settleMs={250} onCommit={setEnd} />
          </div>
        </div>
      ) : (
        <div className="mb-3 flex gap-2">
          {timeSelect("開始", start, START_OPTIONS, changeStart)}
          {timeSelect("終了", end, endOptionsAfter(start), setEnd)}
        </div>
      )}

      <label className="mb-2 block">
        <span className="mb-1 block text-xs font-bold">行動内容</span>
        <input
          value={content}
          maxLength={100}
          onChange={(e) => { setContent(e.target.value); setIsSleep(false); setError(null); }}
          placeholder="選ぶか、直接入力"
          className="min-h-11 w-full rounded-lg border border-gray-400 bg-surface px-3 text-base"
        />
      </label>

      <div className="mb-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-bold">よく使う行動</span>
          <button type="button" aria-pressed={organize} onClick={() => setOrganize((o) => !o)} className="min-h-8 rounded-md border border-line bg-surface px-2 text-xs">
            {organize ? "整理を終える" : "整理"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {shortcuts.map((p) => (
            <span key={p.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => (organize ? undefined : pick(p))}
                className={`min-h-9 rounded-full border px-3 text-sm ${content === p.label ? "border-teal-deep bg-teal-deep font-bold text-white" : "border-gray-400 bg-surface"}`}
              >
                {p.label}
              </button>
              {organize && !p.is_sleep && (
                <button type="button" aria-label={`${p.label}を選択肢から削除`} onClick={() => setRemoving({ id: p.id, label: p.label })} className="-ml-2 h-6 w-6 rounded-full bg-red-600 text-xs font-bold text-white">×</button>
              )}
            </span>
          ))}
          {more.length > 0 && (
            <button type="button" aria-expanded={moreOpen} aria-label="ほかの行動の一覧" onClick={() => setMoreOpen((o) => !o)} className="min-h-9 rounded-full border border-gray-400 bg-surface px-3 text-sm">…</button>
          )}
        </div>
        {moreOpen && (
          <ul className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-line bg-surface">
            {more.map((p) => (
              <li key={p.id} className="flex items-center justify-between border-b border-line-soft px-3 last:border-0">
                <button type="button" onClick={() => { pick(p); setMoreOpen(false); }} className="min-h-10 flex-1 text-left text-sm">{p.label}</button>
                {!p.is_sleep && (
                  <button type="button" onClick={() => setRemoving({ id: p.id, label: p.label })} className="min-h-9 px-2 text-xs text-red-700 underline">削除</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="mb-3 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" checked={highlight} onChange={(e) => setHighlight(e.target.checked)} className="h-5 w-5 accent-red-600" />
        強調する（赤字・太字で印刷）
      </label>

      {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800">{error}</p>}

      <div className="flex gap-2">
        <button type="button" onClick={save} className="min-h-11 flex-1 rounded-xl bg-brand-600 text-sm font-bold text-white hover:bg-brand-700">
          {mode === "add" ? "追加" : "更新"}
        </button>
        {mode === "edit" && onDelete && (
          <button type="button" onClick={onDelete} className="min-h-11 rounded-xl border border-red-400 px-4 text-sm font-bold text-red-700 hover:bg-red-50">削除</button>
        )}
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm hover:bg-brand-50">閉じる</button>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={`『${removing?.label}』を選択肢から削除しますか？`}
        message="これまでの記録は変わりません。"
        confirmLabel="削除する"
        danger
        onConfirm={() => { if (removing) { deletePreset(removing.id); notify("選択肢を削除しました"); } setRemoving(null); }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
