/**
 * 【新規作成】frontend/src/app/page.tsx
 * メイン画面（/）。W-03（PC）と W-06（スマホ）を、画面幅で切り替える（components/MainScreen.tsx）。
 */
import { Suspense } from "react";
import { MainScreen } from "@/components/MainScreen";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <MainScreen />
    </Suspense>
  );
}
