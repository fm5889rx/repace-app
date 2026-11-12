"use client";

/**
 * 【新規作成】frontend/src/components/common/useFitScale.ts
 * A4 シート（277mm × 194mm）を、置き場所（コンテナ）の大きさに合わせて縮小する倍率を求める。
 * 画面の縮小（transform: scale）は、画面表示だけに使う。印刷（@media print）では縮小を解除するので、
 * 画面の縮小率は印刷結果に影響しない（設計書 3.3・F-07 の 2.2）。
 * fitHeight が true のときは、幅と高さの両方に収める（PC）。false のときは幅だけに合わせる（スマホ。縦にスクロール）。
 */
import { useLayoutEffect, useState } from "react";

/** 1mm の CSS ピクセル数。 */
export const PX_PER_MM = 96 / 25.4;
export const SHEET_W_PX = 277 * PX_PER_MM;
export const SHEET_H_PX = 193.5 * PX_PER_MM;

export function useFitScale(fitHeight: boolean, minScale = 0.2, maxScale = 1.6) {
  // コールバック ref にして、コンテナが後から現れても（ロック解除など）倍率を求め直す
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    if (!el) return;
    const calc = () => {
      const w = el.clientWidth - 16;
      const h = el.clientHeight - 16;
      if (w <= 0) return;
      let s = w / SHEET_W_PX;
      if (fitHeight && h > 0) s = Math.min(s, h / SHEET_H_PX);
      setScale(Math.min(maxScale, Math.max(minScale, s)));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, fitHeight, minScale, maxScale]);
  return [setEl, scale] as const;
}
