/**
 * 【新規作成】frontend/src/app/not-found.tsx
 * 404 Not Found（存在しない URL）。ルートのレイアウトの中に描画されるので、
 * ログイン状態（ストア）はそのまま保たれる。やさしい共通エラー画面を出す。
 */
import { ErrorScreen } from "@/components/common/ErrorScreen";

export default function NotFound() {
  return <ErrorScreen status={404} />;
}
