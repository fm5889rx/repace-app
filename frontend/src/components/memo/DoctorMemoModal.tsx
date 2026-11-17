"use client";

/**
 * 【新規作成】frontend/src/components/memo/DoctorMemoModal.tsx
 * 診察メモ（F-12）のモーダル。診察で主治医に聞きたいことをメモし、待合室でスマホから見返す。
 * W-06 の「☰ メニュー」と W-03 の上の帯から開く。印刷用紙（W-05）には載せない、本人だけのメモ。
 * 500文字以内。「保存する」で保存し、閉じる。上限を超えたら赤字で知らせて保存しない（食事・日記と同じ作法）。
 */
import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/AppStore";
import { CountLabel } from "@/components/common/LimitedField";
import { DOCTOR_MEMO_LIMIT, countChars } from "@/lib/chars";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function DoctorMemoModal({ open, onClose }: Props) {
  if (!open) return null;
  return <Inner onClose={onClose} />;
}

function Inner({ onClose }: { onClose: () => void }) {
  const { user, saveDoctorMemo, notify } = useAppStore();
  const saved = user?.doctor_memo ?? "";
  const [text, setText] = useState(saved);
  const ref = useRef<HTMLTextAreaElement>(null);
  const count = countChars(text);
  const over = count > DOCTOR_MEMO_LIMIT;
  const changed = text !== saved;

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (over || busy) return;
    setBusy(true);
    const ok = await saveDoctorMemo(text); // A-06。失敗はストアがスナックバーで知らせる
    setBusy(false);
    if (ok) {
      notify("診察メモを保存しました");
      onClose();
    }
  };

  return (
    <div className="rp-no-print fixed inset-0 z-[95] flex items-end justify-center bg-black/40 px-0 sm:items-center sm:px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doctor-memo-title"
        className="w-full max-w-md rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="doctor-memo-title" className="text-base font-bold text-ink">診察メモ</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">次の診察で、先生に聞きたいことや相談したいことを書いておけます。あなただけのメモで、印刷用紙には載りません。</p>
        <textarea
          ref={ref}
          aria-label="診察メモ"
          rows={8}
          value={text}
          placeholder={"例）\n・夜に目が覚めることが増えた\n・薬を飲むと午前中に眠くなる\n・復職の時期について相談したい"}
          onChange={(e) => setText(e.target.value)}
          className={`mt-3 w-full resize-none rounded-xl border-2 bg-surface px-3 py-2 text-base leading-6 outline-none ${over ? "border-red-500" : "border-line focus:border-brand-600"}`}
        />
        <div className="mt-1 flex items-center justify-between">
          <CountLabel count={count} limit={DOCTOR_MEMO_LIMIT} />
          {over && <span className="text-xs text-danger">文字数を減らすと保存できます</span>}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={save}
            disabled={over || busy}
            className="min-h-11 rounded-xl border border-brand-600 bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:border-gray-300 disabled:bg-gray-300 disabled:text-gray-500"
          >
            {busy ? "保存しています…" : "保存する"}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm text-ink hover:bg-brand-50">
            {changed ? "保存しないで閉じる" : "閉じる"}
          </button>
        </div>
      </div>
    </div>
  );
}
