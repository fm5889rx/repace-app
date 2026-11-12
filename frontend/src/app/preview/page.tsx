/**
 * 【新規作成】frontend/src/app/preview/page.tsx
 * W-05 PDFプレビュー画面（/preview）。useSearchParams を使うため Suspense で包む。
 */
import { Suspense } from "react";
import { PreviewScreen } from "@/components/preview/PreviewScreen";

export default function PreviewPage() {
  return (
    <Suspense fallback={null}>
      <PreviewScreen />
    </Suspense>
  );
}
