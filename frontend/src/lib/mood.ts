/**
 * 【新規作成】frontend/src/lib/mood.ts
 * 気分・疲労感の選択肢の言葉と色の定義（PC とスマホで共通。二重に定義しない。F-05 の 2.2）。
 * 疲労感は、画面では「元気の残量」（0〜95%）で選び、保存・グラフ・PDF は疲労感の強さ（5〜100）で扱う。
 * 変換はこのファイルの2つの関数だけで行う。
 */

/** 元気の残量 → 疲労感の強さ（100 − 残量）。 */
export function remainToFatigue(remain: number): number {
  return 100 - remain;
}

/** 疲労感の強さ → 元気の残量（100 − 強さ）。 */
export function fatigueToRemain(fatigue: number): number {
  return 100 - fatigue;
}

/** 元気の残量の選べる値（0〜95%の5%刻み、全20段階）。 */
export const REMAIN_VALUES: number[] = Array.from({ length: 20 }, (_, i) => i * 5);

export type RemainBand = "red" | "yellow" | "green";

/** 残量に応じた帯（0〜20 赤、25〜75 黄、80〜95 緑）。 */
export function remainBand(remain: number): RemainBand {
  if (remain <= 20) return "red";
  if (remain <= 75) return "yellow";
  return "green";
}

/** 帯ごとの言葉。 */
export const BAND_WORD: Record<RemainBand, string> = {
  red: "限界…",
  yellow: "ちょっと疲れた",
  green: "まだ元気",
};

/** 帯ごとの色（枠・印・ゲージの塗り）。文字は濃い色で、背景とのコントラストを保つ。 */
export const BAND_COLOR: Record<RemainBand, { fill: string; text: string; soft: string }> = {
  red: { fill: "rgb(239, 68, 68)", text: "#8f1d1d", soft: "#fde4e4" },
  yellow: { fill: "rgb(234, 179, 8)", text: "#6b4e00", soft: "#fdf3c9" },
  green: { fill: "rgb(34, 197, 94)", text: "#14572e", soft: "#d9f5e3" },
};

/** 「60% ちょっと疲れた」の形の表示。 */
export function remainLabel(remain: number): string {
  return `${remain}% ${BAND_WORD[remainBand(remain)]}`;
}

/** 1日の気分（％）の顔絵文字5つ。 */
export const FACES: { value: number; emoji: string; word: string }[] = [
  { value: 100, emoji: "😆", word: "とても良い" },
  { value: 75, emoji: "🙂", word: "良い" },
  { value: 50, emoji: "😐", word: "ふつう" },
  { value: 25, emoji: "🙁", word: "悪い" },
  { value: 5, emoji: "😢", word: "とても悪い" },
];

/** 1日の気分の表示（「75% 🙂 良い」。顔の値以外は「65%」だけ）。 */
export function dayMoodLabel(v: number): string {
  const f = FACES.find((x) => x.value === v);
  return f ? `${v}% ${f.emoji} ${f.word}` : `${v}%`;
}

/** 5〜100 の5刻み（20段階）。 */
export const MOOD_VALUES: number[] = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);
