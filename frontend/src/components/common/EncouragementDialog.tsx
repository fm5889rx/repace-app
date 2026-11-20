"use client";

/**
 * 【新規作成】frontend/src/components/common/EncouragementDialog.tsx
 * 週を確定した直後に出す、労いのポップアップ（F-14。W-03・W-06 で共通）。
 * 週の集計の数値だけから作った短いメッセージを表示する（保存しない。閉じたら終わり）。
 */
import { useEffect, useRef } from "react";

interface Props {
  message: string | null;
  /** true の間は「メッセージを用意しています…」を出す（確定は済んでいる）。 */
  waiting?: boolean;
  onClose: () => void;
}

export function EncouragementDialog({ message, waiting = false, onClose }: Props) {
  const shown = waiting ? null : message;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (message === null && !waiting) return;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [message, waiting, onClose]);
  if (shown === null && !waiting) return null;
  return (
    <div className="rp-no-print fixed inset-0 z-[95] flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cheer-title"
        className="w-full max-w-sm rounded-2xl border border-brand-200 bg-surface p-6 text-center shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-2xl">🌿</div>
        <h2 id="cheer-title" className="mt-3 text-base font-bold text-brand-700">1週間、おつかれさまでした</h2>
        <p className="mt-3 text-sm leading-7 text-ink" role={waiting ? "status" : undefined}>{waiting ? "メッセージを用意しています…" : shown}</p>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">この言葉は、今週の記録の数字（日数・睡眠・気分など）だけから作っています。日記や食事の文章は使っていません。</p>
        <button
          type="button"
          ref={ref}
          onClick={onClose}
          className="mt-5 min-h-11 w-full rounded-xl border border-brand-600 bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700"
        >
          {waiting ? "閉じる" : "ありがとう"}
        </button>
      </div>
    </div>
  );
}
