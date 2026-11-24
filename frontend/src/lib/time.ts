/**
 * 【新規作成】frontend/src/lib/time.ts
 * 時刻（"HH:MM"）と分（0〜1440）の変換、15分刻みの選択肢、区間の整列・重なりの判定。
 */
import type { Segment } from "@/types/api";

/** "HH:MM" を分にする（"24:00" は 1440）。 */
export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** 分を "HH:MM" にする。 */
export function toTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 開始時刻の選択肢（00:00〜23:45）。 */
export const START_OPTIONS: string[] = Array.from({ length: 96 }, (_, i) => toTime(i * 15));

/** 終了時刻の選択肢（開始より後、24:00 まで。0:00 は並べない）。 */
export function endOptionsAfter(start: string): string[] {
  const s = toMin(start);
  const list: string[] = [];
  for (let m = s + 15; m <= 1440; m += 15) list.push(toTime(m));
  return list;
}

/** 開始時刻の早い順（同じなら終了が早い順）に並べた複製。 */
export function sortSegments(segs: Segment[]): Segment[] {
  return [...segs].sort(
    (a, b) => toMin(a.start) - toMin(b.start) || toMin(a.end) - toMin(b.end),
  );
}

/** 睡眠の合計時間（時間。小数1位）。画面に先に反映するための、同じ日の睡眠区間だけの足し算（サーバーの値が届いたら置き換える）。 */
export function sleepHoursOf(segs: Segment[]): number {
  const min = segs.filter((s) => s.is_sleep).reduce((a, s) => a + toMin(s.end) - toMin(s.start), 0);
  return Math.round((min / 60) * 10) / 10;
}

/** 隙間（未入力の時間帯）を返す。重なる区間は連結して数える。 */
export function gapsOf(segs: Segment[]): { start: number; end: number }[] {
  const sorted = sortSegments(segs);
  const gaps: { start: number; end: number }[] = [];
  let cursor = 0;
  for (const s of sorted) {
    const a = toMin(s.start);
    if (a > cursor) gaps.push({ start: cursor, end: a });
    cursor = Math.max(cursor, toMin(s.end));
  }
  if (cursor < 1440) gaps.push({ start: cursor, end: 1440 });
  return gaps;
}

/** 区間 [start,end) と重なる既存の区間の数が、3つ以上になる時間帯があるか（重ねられるのは2つまで）。 */
export function exceedsOverlapLimit(segs: Segment[]): boolean {
  const points = new Set<number>();
  segs.forEach((s) => {
    points.add(toMin(s.start));
    points.add(toMin(s.end));
  });
  const sorted = [...points].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length - 1; i++) {
    const mid = (sorted[i] + sorted[i + 1]) / 2;
    const n = segs.filter((s) => toMin(s.start) <= mid && mid < toMin(s.end)).length;
    if (n >= 3) return true;
  }
  return false;
}

/** 開始時刻の初期値（F-03 の 2.2）。gapStart があれば隙間の開始、なければ最後の行動の終了、無ければ 00:00。 */
export function defaultStart(segs: Segment[], gapStart?: number): string {
  if (gapStart !== undefined) return toTime(gapStart);
  if (segs.length === 0) return "00:00";
  const last = Math.max(...segs.map((s) => toMin(s.end)));
  return last >= 1440 ? "00:00" : toTime(last);
}

/** 終了時刻の初期値（開始の15分後。開始が 23:45 なら 24:00）。 */
export function defaultEnd(start: string): string {
  return toTime(Math.min(toMin(start) + 15, 1440));
}

/** 所要時間の表示（分 → "1時間30分" / "45分" / "2時間"）。吹き出し・ドラッグ中のラベルで使う。 */
export function durationLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** 区間の範囲の表示（"09:00〜10:30（1時間30分）"）。 */
export function rangeLabel(startMin: number, endMin: number): string {
  return `${toTime(startMin)}〜${toTime(endMin)}（${durationLabel(endMin - startMin)}）`;
}
