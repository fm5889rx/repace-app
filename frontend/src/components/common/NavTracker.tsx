"use client";

/**
 * 【新規作成】frontend/src/components/common/NavTracker.tsx
 * 画面を開いた時点のブラウザ履歴の長さを覚える（lib/navHistory.ts）。ルートのレイアウトに1つだけ置く。
 * 何も描画しない。
 */
import { useEffect } from "react";
import { initNavHistory } from "@/lib/navHistory";

export function NavTracker() {
  useEffect(() => {
    initNavHistory();
  }, []);
  return null;
}
