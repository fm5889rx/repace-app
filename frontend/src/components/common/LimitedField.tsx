"use client";

/**
 * 【新規作成】frontend/src/components/common/LimitedField.tsx
 * 文字数に応じて枠線の色が変わる入力欄（食事・日記。PC・スマホ共通。F-04 の 2.2）。
 * - フォーカスがあるとき、枠線の色だけを、上限に対する割合に応じて滑らかに変える（緑→黄→赤）。
 * - 上限を超えても入力はロックしない。超えた文字だけを赤字にする（textarea の背後に同じ文字を重ねて描く）。
 * - 1 行の欄（multiline でない）は、Enter キーで確定して保存する（日本語の変換中は除く。Q-128）。
 * - 色だけに頼らず、残り文字数・超過の数字とメッセージは、呼び出し側が併記する。
 */
import { useEffect, useRef, useState } from "react";
import { borderColorFor, countChars } from "@/lib/chars";
import { confirmOnEnter } from "@/lib/enterConfirm";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  /** 色を決める基準の文字数と上限（食事は5項目の合計） */
  totalCount: number;
  limit: number;
  /** この欄の末尾から、赤字にする文字数 */
  overCount: number;
  ariaLabel: string;
  placeholder?: string;
  multiline?: boolean;
  minRows?: number;
  disabled?: boolean;
  className?: string;
}

export function LimitedField({
  value, onChange, onBlur, totalCount, limit, overCount, ariaLabel, placeholder, multiline, minRows = 1, disabled, className = "",
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const chars = Array.from(value);
  const ok = chars.slice(0, chars.length - overCount).join("");
  const over = overCount > 0 ? chars.slice(chars.length - overCount).join("") : "";

  // 内容に合わせて高さを自動で広げる
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, minRows]);

  const border = focused ? borderColorFor(totalCount, limit) : undefined;
  const common = "px-3 py-2 text-base leading-6 break-words whitespace-pre-wrap";
  return (
    <div
      className={`relative rounded-xl border-2 bg-surface ${focused ? "" : "border-line"} ${disabled ? "bg-gray-100" : ""} ${className}`}
      style={{ borderColor: border, minHeight: `${minRows * 24 + 16}px` }}
    >
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${common} text-ink`}>
        {ok}
        {over && <span className="text-red-600 underline decoration-red-300">{over}</span>}
        {!value && placeholder && <span className="text-gray-400">{placeholder}</span>}
      </div>
      <textarea
        ref={ref}
        value={value}
        rows={minRows}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(multiline ? e.target.value : e.target.value.replace(/\n/g, ""))}
        onKeyDown={(e) => {
          // 1 行の欄では、Enter（日本語の変換中を除く）で確定して保存する（Q-128）。複数行の欄は改行のまま
          if (!multiline) confirmOnEnter(e);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        className={`relative block w-full resize-none overflow-hidden bg-transparent ${common} text-transparent caret-ink outline-none selection:bg-brand-200 selection:text-ink`}
        style={{ minHeight: `${minRows * 24 + 16}px` }}
      />
    </div>
  );
}

/** 残り文字数の表示（上限を超えたら「超過 N 文字」）。 */
export function CountLabel({ count, limit }: { count: number; limit: number }) {
  const left = limit - count;
  return left >= 0 ? (
    <span className="text-xs text-muted">残り {left} 文字</span>
  ) : (
    <span className="text-xs font-bold text-danger">超過 {-left} 文字</span>
  );
}

export { countChars };
