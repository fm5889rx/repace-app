/**
 * 【新規作成】frontend/src/lib/chars.ts
 * 文字数の数え方（Unicode のコードポイント数。絵文字を含む入力でもサーバーの検査と一致させる）と、
 * 文字数に応じた枠線の色（緑→黄→赤を滑らかに補間。F-04 の 2.2）。
 */

/** コードポイント数で文字数を数える（string.length は使わない）。 */
export function countChars(s: string | null | undefined): number {
  return s ? Array.from(s).length : 0;
}

/** 食事の合計上限・日記の上限。 */
export const MEAL_LIMIT = 70;
export const DIARY_LIMIT = 90;
export const GOAL_LIMIT = 40;
export const REFLECTION_LIMIT = 250;

/** 「今週の所感」欄の記入例（空のときだけ見える。印刷には出さない）。 */
export const REFLECTION_PLACEHOLDER =
  "例：今週の目標の達成度合いや、睡眠リズム・気分の変化で気づいたことなどを書いてみましょう（250文字以内）";

/** 診察メモ（F-12）の上限。 */
export const DOCTOR_MEMO_LIMIT = 500;

// 白・紙色（#faf8f3）の背景に対して、UI 部品の境界の目安 3:1 以上（WCAG 1.4.11）になる濃さにしてある
// （補間の途中の色も 3.4:1 以上。Q-52）
const GREEN: [number, number, number] = [22, 142, 68];
const YELLOW: [number, number, number] = [184, 121, 0];
const ORANGE: [number, number, number] = [214, 86, 14];
const RED: [number, number, number] = [220, 38, 38];

function mix(a: [number, number, number], b: [number, number, number], t: number): string {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/**
 * 入力欄の枠線の色。上限の 5/12 まで緑、5/6 まで黄〜オレンジへ連続して変化、上限までに赤へ。
 * 段階ではなく連続的に補間する。
 */
export function borderColorFor(count: number, limit: number): string {
  const r = count / limit;
  if (r <= 5 / 12) return mix(GREEN, GREEN, 0);
  if (r <= 5 / 6) {
    const t = (r - 5 / 12) / (5 / 12);
    return t < 0.5 ? mix(GREEN, YELLOW, t * 2) : mix(YELLOW, ORANGE, (t - 0.5) * 2);
  }
  const t = Math.min((r - 5 / 6) / (1 / 6), 1);
  return mix(ORANGE, RED, t);
}

/** 上限を超えた分だけを切り出す（超えた文字を赤字で示すため）。 */
export function splitOver(s: string, limit: number): { ok: string; over: string } {
  const chars = Array.from(s);
  return { ok: chars.slice(0, limit).join(""), over: chars.slice(limit).join("") };
}
