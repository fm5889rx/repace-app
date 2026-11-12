"use client";

/**
 * 【新規作成】frontend/src/components/common/DrumRoll.tsx
 * ドラムロール（縦に回して選ぶ部品）。CSS の scroll-snap で1項目ずつ止まる。
 * スクロールが止まって settleMs（既定 0.6 秒）たったときだけ onCommit を呼ぶ（回している途中は呼ばない）。
 * 親から value が変わったときは、その位置へ動かす。キーボード（↑↓）でも1項目ずつ動かせる。
 * 親のスワイプ判定と干渉しないよう data-no-swipe を付ける。
 */
import { useEffect, useRef, useState } from "react";

export interface DrumItem<T> {
  value: T;
  label: string;
}

interface Props<T> {
  items: DrumItem<T>[];
  value: T;
  onCommit: (value: T) => void;
  ariaLabel: string;
  settleMs?: number;
  /** 表示する行数（奇数。既定 3） */
  rows?: number;
  disabled?: boolean;
  /** 選択中の項目の見た目の追加クラス（色の印など） */
  highlightClass?: string;
}

const ITEM_H = 40;

export function DrumRoll<T>({ items, value, onCommit, ariaLabel, settleMs = 600, rows = 3, disabled, highlightClass = "" }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmatic = useRef(false);
  const idx = Math.max(0, items.findIndex((i) => i.value === value));
  const [preview, setPreview] = useState(idx);
  const pad = ((rows - 1) / 2) * ITEM_H;

  // 親の値が変わったら、その位置へ動かす
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPreview(idx);
    const target = idx * ITEM_H;
    if (Math.abs(el.scrollTop - target) > 1) {
      programmatic.current = true;
      el.scrollTo({ top: target });
      window.setTimeout(() => {
        programmatic.current = false;
      }, 80);
    }
  }, [idx, items]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const settle = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_H)));
    setPreview(i);
    if (items[i].value !== value) onCommit(items[i].value);
  };

  const onScroll = () => {
    if (programmatic.current || disabled) return;
    const el = ref.current;
    if (el) setPreview(Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_H))));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(settle, settleMs);
  };

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ top: Math.min(items.length - 1, Math.max(0, i)) * ITEM_H, behavior: "smooth" });
  };

  return (
    <div className={`relative ${disabled ? "opacity-60" : ""}`} data-no-swipe>
      <div
        className="pointer-events-none absolute inset-x-0 z-10 rounded-lg border-2 border-brand-500 bg-brand-50/40"
        style={{ top: pad, height: ITEM_H }}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="listbox"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-activedescendant={undefined}
        onScroll={onScroll}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            goTo(preview + 1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            goTo(preview - 1);
          }
        }}
        className="rp-drum overflow-y-scroll rounded-xl border border-line bg-surface"
        style={{ height: ITEM_H * rows, scrollSnapType: "y mandatory", overscrollBehavior: "contain", pointerEvents: disabled ? "none" : "auto" }}
      >
        <div style={{ height: pad }} aria-hidden="true" />
        {items.map((it, i) => (
          <div
            key={`${i}`}
            role="option"
            aria-selected={i === preview}
            onClick={() => goTo(i)}
            className={`flex items-center justify-center text-center ${
              i === preview ? `text-base font-bold text-ink ${highlightClass}` : "text-sm text-muted"
            }`}
            style={{ height: ITEM_H, scrollSnapAlign: "center" }}
          >
            {it.label}
          </div>
        ))}
        <div style={{ height: pad }} aria-hidden="true" />
      </div>
    </div>
  );
}
