"use client";

/**
 * 【新規作成】frontend/src/components/common/SelectBox.tsx
 * PC 用のアクセシブルなドロップダウン（ブラウザ標準の select ではなく、色の印を付けられる listbox）。
 * ボタンと role="listbox" の一覧で作り、矢印キー・Enter・Esc・先頭の文字や数字の入力で選べる（F-05 の 2.2）。
 * 閉じているときは、選択中の値を同じ形（例「60% ちょっと疲れた」）と色の印で表示する。
 */
import { useEffect, useId, useRef, useState } from "react";

export interface SelectOption<T> {
  value: T;
  label: string;
  /** 色の印（●）の色 */
  mark?: string;
}

interface Props<T> {
  label: string;
  options: SelectOption<T>[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  /** 先頭に「未入力」を付けるときの value（null など） */
  className?: string;
}

export function SelectBox<T>({ label, options, value, onChange, disabled, className = "" }: Props<T>) {
  const [open, setOpen] = useState(false);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const [active, setActive] = useState(idx);
  const wrap = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef<{ s: string; t: number }>({ s: "", t: 0 });
  const id = useId();
  const cur = options[idx];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const pick = (i: number) => {
    onChange(options[i].value);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setActive(idx);
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key.length === 1) {
      // 先頭の文字や数字の入力で、その項目へ移る
      const now = Date.now();
      typed.current = { s: now - typed.current.t < 800 ? typed.current.s + e.key : e.key, t: now };
      const found = options.findIndex((o) => o.label.startsWith(typed.current.s));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}：${cur?.label ?? ""}`}
        onClick={() => { setActive(idx); setOpen((o) => !o); }}
        onKeyDown={onKey}
        className="flex min-h-9 w-full items-center gap-2 rounded-md border border-gray-400 bg-surface px-2 text-left text-xs hover:border-brand-500 disabled:bg-gray-100"
      >
        {cur?.mark && <span aria-hidden="true" style={{ color: cur.mark }}>●</span>}
        <span className="flex-1 truncate">{cur?.label}</span>
        <span aria-hidden="true" className="text-[10px] text-muted">▼</span>
      </button>
      {open && (
        <ul
          ref={listRef}
          id={id}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-gray-400 bg-surface py-1 text-xs shadow-lg"
        >
          {options.map((o, i) => (
            <li
              key={i}
              role="option"
              aria-selected={i === idx}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); pick(i); }}
              className={`flex cursor-pointer items-center gap-2 px-2 py-1.5 ${i === active ? "bg-brand-100" : ""} ${i === idx ? "font-bold" : ""}`}
            >
              {o.mark && <span aria-hidden="true" style={{ color: o.mark }}>●</span>}
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
