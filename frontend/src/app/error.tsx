"use client";

/**
 * 【新規作成】frontend/src/app/error.tsx
 * 予期しないエラー（500 など）で画面が壊れたときの共通エラー画面。「もう一度試す」で描画をやり直せる。
 * ログインセッションは破棄しない。
 */
import { ErrorScreen } from "@/components/common/ErrorScreen";

export default function GlobalRouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen status={500} onRetry={reset} />;
}
