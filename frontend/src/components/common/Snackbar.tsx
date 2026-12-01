"use client";

/**
 * 【新規作成】frontend/src/components/common/Snackbar.tsx
 * スマホ（W-06）の画面下のスナックバー。同時に表示するのは1件で、新しいものを優先する。
 * 成功（「保存しました」）は3秒で自動的に消える（aria-live="polite"）。元に戻せる保存の直後は、［元に戻す］のボタンを付けて 5〜6 秒出す（Q-115）。
 * エラーは「閉じる」を押すまで残す（aria-live="assertive"）。画面の下端（セーフエリアの上）に出す。
 */
import { useAppStore } from "@/store/AppStore";

export function Snackbar() {
  const { snack, dismissSnack, undo } = useAppStore();
  return (
    <div
      className="rp-no-print pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 16px)" }}
    >
      <div aria-live={snack?.kind === "error" ? "assertive" : "polite"} role="status" className="w-full max-w-sm">
        {snack && (
          <div
            key={snack.id}
            className={`rp-snack pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ${
              snack.kind === "error" ? "bg-red-700 text-white" : snack.kind === "info" ? "bg-brand-700 text-white" : "bg-gray-800 text-white"
            }`}
          >
            <span>{snack.message}</span>
            {snack.undoable && (
              <button type="button" onClick={() => { undo(); }} className="min-h-11 shrink-0 rounded-md px-3 text-sm font-bold text-brand-100 underline underline-offset-2">元に戻す</button>
            )}
            {snack.kind === "error" && (
              <button type="button" onClick={dismissSnack} className="min-h-9 shrink-0 rounded-md border border-white/60 px-3 text-xs">閉じる</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
