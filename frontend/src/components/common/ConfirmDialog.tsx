"use client";

/**
 * 【新規作成】frontend/src/components/common/ConfirmDialog.tsx
 * 確認ダイアログ（ログアウト、未保存の移動、週の確定、選択肢の削除などで共通に使う）。
 * 誤操作しにくいよう、初期フォーカスは「やめる」に置く。Esc で閉じる。
 */
import { useEffect, useRef } from "react";

interface Props {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = "やめる", danger, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="rp-no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 px-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-base font-bold text-ink">{title}</h2>
        {message && <div className="mt-2 text-sm leading-relaxed text-muted">{message}</div>}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${
              danger ? "border-red-400 text-red-700 hover:bg-red-50" : "border-brand-600 bg-brand-600 text-white hover:bg-brand-700"
            }`}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            ref={cancelRef}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm text-ink hover:bg-brand-50"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
