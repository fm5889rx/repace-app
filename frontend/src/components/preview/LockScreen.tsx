"use client";

/**
 * 【新規作成】frontend/src/components/preview/LockScreen.tsx
 * W-05 のアクティベーション・ロック画面（一般アクセス。has_premium_access が false のとき）。
 * A4 の記録表は描画せず、この画面を中央に出す（設計書 F-07 の 2.1、docs/design/PDF出力のアクティベーション.md）。
 * - 案内: 「印刷・PDF出力を行うには、プレミアムアクセスの有効化が必要です。」
 * - 招待コード入力欄と「適用する」。コードが空のあいだは押せない。違うコードは欄の下に「コードが正しくありません。」。
 *   （モックの挙動: REPACE2026 で解除。前後の空白・大文字小文字は区別しない。1分に5回を超えると 429 のメッセージ）
 * - 一般の方: 将来の Stripe 決済への誘導ボタン（今回は押せないモック「決済準備中（NEXTステップ）」）。
 * - 戻るリンク（メイン画面へ）。印刷（@media print）では出さない。
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/AppStore";

export function LockScreen({ backHref }: { backHref: string }) {
  const { activate, notify } = useAppStore();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tries = useRef<number[]>([]);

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
      notify("プレミアムアクセスを有効にしました。", "success");
    } else {
      setBusy(false);
      setError("コードが正しくありません。");
    }
  };

  return (
    <div className="rp-no-print flex flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-line-soft bg-surface p-5 shadow-sm sm:p-7">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-warm-50 text-2xl" aria-hidden="true">🔒</div>
        <h1 className="text-center text-base font-bold leading-relaxed text-ink">
          印刷・PDF出力を行うには、プレミアムアクセスの有効化が必要です。
        </h1>
        <p className="mt-2 text-center text-xs leading-relaxed text-muted">記録の入力・閲覧・グラフは、これまでどおり無料でお使いいただけます。</p>

        <form onSubmit={submit} className="mt-5 rounded-xl border border-brand-200 bg-brand-50/60 p-4" noValidate>
          <h2 className="mb-2 text-sm font-bold">招待コードをお持ちの方</h2>
          <label htmlFor="invite-code" className="sr-only">招待コード</label>
          <input
            id="invite-code"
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
          <h2 className="mb-2 text-sm font-bold">一般の方（コードをお持ちでない方）</h2>
          <button type="button" disabled aria-disabled="true" className="min-h-12 w-full cursor-not-allowed rounded-xl border border-gray-300 bg-gray-200 text-sm font-bold text-gray-500">
            決済準備中（NEXTステップ）
          </button>
          <p className="mt-1.5 text-xs text-muted">決済機能は準備中です。</p>
        </div>

        <div className="mt-4 text-center">
          <Link href={backHref} className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold text-brand-700 underline underline-offset-2">‹ メイン画面に戻る</Link>
        </div>
      </div>
    </div>
  );
}
