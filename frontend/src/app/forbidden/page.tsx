/**
 * 【新規作成】frontend/src/app/forbidden/page.tsx
 * 403 Forbidden（権限のないページ）の共通エラー画面（/forbidden）。
 * API が 403 を返したときに、フロントが遷移する先（先行UIでは、確認用に直接開ける）。
 * ログインセッションは破棄しない。
 */
import { ErrorScreen } from "@/components/common/ErrorScreen";

export default function ForbiddenPage() {
  return <ErrorScreen status={403} />;
}
