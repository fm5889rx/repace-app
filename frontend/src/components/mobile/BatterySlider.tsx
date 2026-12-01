"use client";

/**
 * 【新規作成】frontend/src/components/mobile/BatterySlider.tsx
 * 疲労感（△）の入力: 横向きのバッテリー型スライダー（「元気の残量」。F-05 の 2.1）。
 * 指で触って右へスライドすると、ゲージが指に吸着して満ちる（5%刻み）。選べるのは 0〜95%。
 * 残量に応じてゲージの色と言葉が変わる（0〜20 赤「限界…」、25〜75 黄「ちょっと疲れた」、80〜95 緑「まだ元気」）。
 * 色だけに頼らず、言葉と残量の数字（％）も表示する。未入力は空のボックス。「クリア」で未入力に戻せる。
 * 確定（指を離したとき・キー操作の後）で onCommit を呼ぶ。role="slider"、矢印キーで5%ずつ動かせる。
 * 画面の縦スクロールで値が変わらないよう、指（タッチ・ペン）は「横へ 8px 以上、縦より大きく動いた」ときだけ
 * 操作とみなす（触れただけ・縦へ動かしただけでは変えない）。マウスは、押した位置にすぐ反映する。
 * 値を変えたあと、スナックバー（画面下）に隠れる位置なら、スライダーが見えるようにスクロールする。
 * 値は「元気の残量」で扱う。疲労感の強さへの変換は呼び出し側が lib/mood.ts の関数で行う。
 */
import { useRef, useState } from "react";
import { BAND_COLOR, BAND_WORD, remainBand } from "@/lib/mood";

interface Props {
  remain: number | null;
  onCommit: (remain: number | null) => void;
  disabled?: boolean;
}

const MAX = 95;

/** 指が「横へスライドしている」とみなす最小の移動量（px）。 */
const SLIDE_THRESHOLD = 8;

/** スナックバーに隠れないように、スライダーの下に空けておく高さ（px）。 */
const SNACK_CLEARANCE = 96;

export function BatterySlider({ remain, onCommit, disabled }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const dragging = useRef(false);
  /** 指で触れた位置。横へ動いたと判定するまで、値は変えない。 */
  const origin = useRef<{ x: number; y: number } | null>(null);
  const shown = drag ?? remain;
  const band = shown !== null ? remainBand(shown) : null;
  const color = band ? BAND_COLOR[band] : null;

  /** 指の位置（横）から、5%刻みの残量を求める。 */
  const valueAt = (clientX: number): number => {
    const r = box.current!.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return Math.min(MAX, Math.round((ratio * 100) / 5) * 5);
  };

  /** 値を確定する。スナックバーに隠れそうな位置なら、少しスクロールして見えるようにする。 */
  const commit = (v: number) => {
    onCommit(v);
    const bottom = box.current?.getBoundingClientRect().bottom;
    if (bottom !== undefined && bottom > window.innerHeight - SNACK_CLEARANCE) {
      window.scrollBy({ top: bottom - (window.innerHeight - SNACK_CLEARANCE), behavior: "smooth" });
    }
  };

  const onDown = (e: React.PointerEvent) => {
    if (disabled) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 有効なポインターでないとき（まれ）は、捕捉なしで続ける
    }
    if (e.pointerType === "mouse") {
      dragging.current = true;
      setDrag(valueAt(e.clientX));
    } else {
      origin.current = { x: e.clientX, y: e.clientY };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current && origin.current) {
      const dx = Math.abs(e.clientX - origin.current.x);
      const dy = Math.abs(e.clientY - origin.current.y);
      if (dx < SLIDE_THRESHOLD || dx <= dy) return;
      dragging.current = true;
    }
    if (dragging.current) setDrag(valueAt(e.clientX));
  };
  const onUp = (e: React.PointerEvent) => {
    origin.current = null;
    if (!dragging.current) return;
    dragging.current = false;
    const v = valueAt(e.clientX);
    setDrag(null);
    if (v !== remain) commit(v);
  };
  const cancel = () => {
    origin.current = null;
    dragging.current = false;
    setDrag(null);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const cur = remain ?? 0;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = Math.min(MAX, (remain === null ? 0 : cur + 5));
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = Math.max(0, cur - 5);
    if (next !== null) {
      e.preventDefault();
      commit(next);
    }
  };

  const widthPct = shown === null ? 0 : (Math.max(shown, 3) / 100) * 100;
  return (
    <div data-no-swipe>
      <div className="mb-1 flex items-end justify-between">
        <span className="text-sm font-bold text-ink">疲労感（△）　元気の残量</span>
        {remain !== null && !disabled && (
          <button type="button" onClick={() => onCommit(null)} className="min-h-9 rounded-md px-2 text-xs text-muted underline">クリア</button>
        )}
      </div>
      <div className="flex items-center gap-1">
        <div
          ref={box}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="疲労感（元気の残量）"
          aria-valuemin={0}
          aria-valuemax={MAX}
          aria-valuenow={remain ?? undefined}
          aria-valuetext={remain === null ? "未入力" : `元気の残量 ${remain}%、疲労感の強さ ${100 - remain}`}
          aria-disabled={disabled}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={cancel}
          onKeyDown={onKey}
          className="relative h-14 flex-1 touch-pan-y select-none overflow-hidden rounded-xl border-2 border-gray-500 bg-surface"
          style={{ touchAction: "pan-y" }}
        >
          {/* 空のところに、赤→黄→緑の薄いガイド */}
          <div className="absolute inset-0 opacity-25" style={{ background: "linear-gradient(90deg, rgb(239,68,68) 0%, rgb(234,179,8) 50%, rgb(34,197,94) 100%)" }} aria-hidden="true" />
          {shown !== null && color && (
            <div
              className="absolute inset-y-0 left-0 transition-[width] duration-100"
              style={{ width: `${widthPct}%`, background: color.fill }}
              aria-hidden="true"
            />
          )}
          <div className="absolute inset-0 flex items-center justify-center text-sm font-bold" style={{ color: color?.text ?? "#66737c" }}>
            {shown === null ? "未入力（ここを横になぞって選びます）" : `${shown}% ${BAND_WORD[remainBand(shown)]}`}
          </div>
        </div>
        {/* バッテリーの端子 */}
        <div className="h-5 w-1.5 rounded-r bg-gray-500" aria-hidden="true" />
      </div>
    </div>
  );
}
