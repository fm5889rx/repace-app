"use client";

/**
 * 【新規作成】frontend/src/components/preview/ActivationModal.tsx
 * W-05 のアクティベーション・モーダル（未アクティベーションの利用者が「🔒 印刷（PDFとして保存）」を押したとき）。
 * （前の「ロック画面」に代わるもの。W-05 のプレビューは全員が見られ、未アクティベーションには「SAMPLE」の透かしが重なる。）
 * - 案内: 「印刷・PDF出力を行うには、プレミアムアクセスの有効化が必要です。」
 * - 招待コード入力欄と「適用する」。コードが空のあいだは押せない。違うコードは欄の下に「コードが正しくありません。」。
 *   （モックの挙動: REPACE2026 で成功。前後の空白・大文字小文字は区別しない。1分に5回を超えると 429 のメッセージ）
 * - 一般の方: 将来の Stripe 決済への誘導ボタン（今回は押せないモック「決済準備中（NEXTステップ）」）。
 * - 成功したらモーダルを閉じ、「SAMPLE」の透かしが即座に消える（そのまま印刷ダイアログを開ける状態）。
 * 印刷（@media print）では出さない。Esc・背景のクリック・「閉じる」で閉じられる。
 */
import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/AppStore";

export function ActivationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { activate, notify } = useAppStore();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tries = useRef<number[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    await new Promise((r) => setTimeout(r, 350)); // モックの通信待ち
    const now = Date.now();
    tries.current = [...tries.current.filter((t) => now - t < 60_000), now];
    if (tries.current.length > 5) {
      setBusy(false);
      setError("試行回数が多すぎます。しばらくしてからやり直してください。");
      return;
    }
    if (activate(code)) {
      notify("プレミアムアクセスを有効にしました。印刷できます。", "success");
      setBusy(false);
      setCode("");
      onClose();
    } else {
      setBusy(false);
      setError("コードが正しくありません。");
    }
  };

  return (
    <div className="rp-no-print fixed inset-0 z-[75] flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activation-title"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line-soft bg-surface p-5 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-warm-50 text-2xl" aria-hidden="true">🔒</div>
        <h2 id="activation-title" className="text-center text-base font-bold leading-relaxed text-ink">
          印刷・PDF出力を行うには、プレミアムアクセスの有効化が必要です。
        </h2>
        <p className="mt-2 text-center text-xs leading-relaxed text-muted">
          プレビューの確認や、記録の入力・閲覧・グラフは、これまでどおり無料でお使いいただけます。
        </p>

        <form onSubmit={submit} className="mt-5 rounded-xl border border-brand-200 bg-brand-50/60 p-4" noValidate>
          <h3 className="mb-2 text-sm font-bold">招待コードをお持ちの方</h3>
          <label htmlFor="invite-code" className="sr-only">招待コード</label>
          <input
            id="invite-code"
            ref={input}
            name="invite_code"
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="招待コードを入力"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "invite-error" : undefined}
            onChange={(e) => { setCode(e.target.value); setError(null); }}
            className={`min-h-12 w-full rounded-xl border bg-surface px-3 text-base ${error ? "border-danger ring-1 ring-danger" : "border-line focus:border-brand-500"}`}
          />
          {error && <p id="invite-error" role="alert" className="mt-1.5 text-xs font-bold text-danger">{error}</p>}
          <button
            type="submit"
            disabled={!code.trim() || busy}
            className="mt-3 min-h-12 w-full rounded-xl bg-brand-600 text-base font-bold text-white hover:bg-brand-700 disabled:bg-gray-300 disabled:text-gray-500"
          >
            {busy ? "確認しています…" : "適用する"}
          </button>
        </form>

        <div className="mt-3 rounded-xl border border-line bg-paper p-4">
          <h3 className="mb-2 text-sm font-bold">一般の方（コードをお持ちでない方）</h3>
          <button type="button" disabled aria-disabled="true" className="min-h-12 w-full cursor-not-allowed rounded-xl border border-gray-300 bg-gray-200 text-sm font-bold text-gray-500">
            決済準備中（NEXTステップ）
          </button>
          <p className="mt-1.5 text-xs text-muted">決済機能は準備中です。</p>
        </div>

        <button type="button" onClick={onClose} className="mt-4 min-h-11 w-full rounded-xl border border-line bg-surface text-sm text-ink hover:bg-brand-50">
          閉じる
        </button>
      </div>
    </div>
  );
}
