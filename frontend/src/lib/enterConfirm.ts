/**
 * 【新規作成】frontend/src/lib/enterConfirm.ts
 * 1 行の入力欄で、Enter キーを「確定（欄を外す＝自動保存）」として扱う共通処理（Q-128）。
 * 日本語の変換中の Enter（漢字を決める Enter）では何もしない。変換が終わったあとの Enter だけが、欄の onBlur を動かす。
 * 判定: isComposing（変換中）。Safari は、変換を確定する Enter でも isComposing が false で届くことがあるので、
 * keyCode 229（IME 処理中）も合わせて見る。
 */
import type { KeyboardEvent } from "react";

/** 変換中の Enter か。 */
export function isImeEnter(e: KeyboardEvent<HTMLElement>): boolean {
  return e.nativeEvent.isComposing || e.keyCode === 229;
}

/**
 * onKeyDown に渡す。Enter（変換中を除く）のとき、改行させず blur() して、onBlur の自動保存を動かす。
 * 変換中の Enter は、改行だけ止めて、ブラウザの変換の確定に任せる。
 */
export function confirmOnEnter(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>): void {
  if (e.key !== "Enter") return;
  e.preventDefault();
  if (isImeEnter(e)) return;
  e.currentTarget.blur();
}
