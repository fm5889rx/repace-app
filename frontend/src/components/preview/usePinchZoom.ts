"use client";

/**
 * 【新規作成】frontend/src/components/preview/usePinchZoom.ts
 * W-05（スマホ）の、記録表の枠の中だけで効くピンチ拡大。
 * ブラウザ標準のピンチは、ページ全体（上の帯の印刷ボタンまで）を拡大してしまうので、画面側で
 * `touch-action: pan-x pan-y` を付けて止め、2 本指の距離の比で、記録表の拡大率（zoom）を変える（Ver.1.0.32）。
 * 拡大率は、ボタン（−・＋・全体）と同じ値を使う（1〜4 倍）。
 * iPhone の Safari は touch-action だけではページのピンチを止められないので、Safari 独自の gesture イベントと、
 * 2 本指の touchmove も、この画面にいる間は取り消す（Ver.1.0.33）。
 */
import { useEffect, useRef } from "react";

const MIN = 1;
const MAX = 4;

function distance(t: React.TouchList): number {
  const dx = t[0].clientX - t[1].clientX;
  const dy = t[0].clientY - t[1].clientY;
  return Math.hypot(dx, dy);
}

/** 枠に渡す touch のハンドラを返す。2 本指のときだけ拡大率を変え、1 本指のスクロールには触れない。 */
export function usePinchZoom(zoom: number, setZoom: (z: number) => void) {
  const start = useRef<{ d: number; z: number } | null>(null);
  // この画面にいる間、ページ全体のピンチ拡大を止める（上の帯の印刷ボタンまで拡大されるため）
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const stopTwoFingers = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    document.addEventListener("gesturestart", stop);
    document.addEventListener("gesturechange", stop);
    document.addEventListener("touchmove", stopTwoFingers, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("touchmove", stopTwoFingers);
    };
  }, []);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length === 2) start.current = { d: distance(e.touches), z: zoom };
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      if (!s || e.touches.length !== 2 || s.d === 0) return;
      setZoom(Math.min(MAX, Math.max(MIN, s.z * (distance(e.touches) / s.d))));
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (e.touches.length < 2) start.current = null;
    },
  };
}
