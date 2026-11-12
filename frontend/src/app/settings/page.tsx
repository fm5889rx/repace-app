/**
 * 【新規作成】frontend/src/app/settings/page.tsx
 * W-04 設定画面（/settings）。先行 UI の範囲外（今回は W-01〜W-03・W-05・W-06）のため、
 * メニューのリンク先が行き止まりにならないよう、準備中の仮ページだけを置く。
 */
import Link from "next/link";

export default function SettingsPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-lg font-bold">設定（W-04）</h1>
      <p className="text-sm text-muted">この画面は、先行UIの範囲外のため準備中です。</p>
      <Link href="/" className="min-h-11 rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-bold hover:bg-brand-50">
        記録に戻る
      </Link>
    </main>
  );
}
