/**
 * 【新規作成】frontend/src/app/login/page.tsx
 * W-01 ログイン画面（/login）。useSearchParams を使うフォームを Suspense で包む。
 */
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
