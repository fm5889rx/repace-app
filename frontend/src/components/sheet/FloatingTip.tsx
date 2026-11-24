"use client";

/**
 * 【新規作成】frontend/src/components/sheet/FloatingTip.tsx
 * W-03 の記録表で、マウスに付いて動く小さな吹き出し（Ver.1.1.0・Q-114・Q-116）。
 * - 行動の枠にマウスを載せたときの、時間・所要時間・内容の全文（Q-114）。
 * - ドラッグで行動の時間を選んでいる最中の、指している時刻の範囲（Q-116）。
 * `document.body` へ出して（createPortal）、記録表の縮小（transform: scale）や overflow-hidden の影響を避ける。
 * 動きのたびに React を描き直さないよう、位置と文字は DOM へ直接書く（show / move / hide のハンドル）。
 * pointer-events: none なので、マウスの動きをじゃましない。画面の右端・下端では、カーソルの左上へ反転する。
 * 印刷（W-05）には出ない（rp-no-print）。
 */
import { useImperativeHandle, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/** 吹き出しの操作（親が ref で受け取る）。 */
export interface TipHandle {
  /** 文字（1 行ごとの配列）と位置（画面の座標）を指定して表示する。 */
  show: (x: number, y: number, lines: string[]) => void;
  /** 文字はそのままで、位置だけ動かす。 */
  move: (x: number, y: number) => void;
  /** 隠す。 */
  hide: () => void;
}

const GAP = 12; // カーソルとの間隔（px）

export function FloatingTip({ handle }: { handle: React.Ref<TipHandle> }) {
  const el = useRef<HTMLDivElement>(null);
  // 画面（ブラウザ）で描くときだけ true（サーバー側の描画では body がないので出さない）
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  /** 画面の端でカーソルの反対側へ反転した位置に置く。 */
  const place = (x: number, y: number) => {
    const t = el.current;
    if (!t) return;
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    const left = x + GAP + w > window.innerWidth ? Math.max(4, x - GAP - w) : x + GAP;
    const top = y + GAP + h > window.innerHeight ? Math.max(4, y - GAP - h) : y + GAP;
    t.style.transform = `translate(${left}px, ${top}px)`;
  };

  useImperativeHandle(handle, () => ({
    show(x, y, lines) {
      const t = el.current;
      if (!t) return;
      t.replaceChildren(
        ...lines.map((text, i) => {
          const d = document.createElement("div");
          d.textContent = text;
          if (i === 0) d.className = "font-bold tabular-nums";
          return d;
        }),
      );
      t.style.display = "block";
      place(x, y);
    },
    move(x, y) {
      if (el.current?.style.display === "block") place(x, y);
    },
    hide() {
      if (el.current) el.current.style.display = "none";
    },
  }));

  if (!mounted) return null;
  return createPortal(
    <div
      ref={el}
      role="tooltip"
      className="rp-no-print pointer-events-none fixed left-0 top-0 z-[90] max-w-xs whitespace-pre-wrap break-words rounded-lg bg-ink px-3 py-2 text-xs leading-5 text-white shadow-lg"
      style={{ display: "none" }}
    />,
    document.body,
  );
}
