/**
 * 【新規作成】frontend/src/lib/segmentLayout.ts
 * 24時間グリッド（W-03・W-05）の区間の描画計画。
 * 同じ時間帯に2つの行動が重なる部分だけを上下2段に分け、その部分の行動内容は先頭の全角1文字
 * （半角は2文字）だけにする。重なっていない部分は、行動内容を区間いっぱいに表示する。
 * 睡眠のように長い区間は、内容を1回だけ書く。
 */
import type { Segment } from "@/types/api";
import { toMin } from "@/lib/time";

/** 描画する1つの部品（区間の一部）。 */
export interface Piece {
  key: string;
  startMin: number;
  endMin: number;
  /** 'full'=行全体、'top'=上段、'bottom'=下段 */
  lane: "full" | "top" | "bottom";
  /** 表示する文字（null は何も書かない） */
  text: string | null;
  segment: Segment;
  /** 元の区間の添字（クリックで編集するため） */
  index: number;
}

/** 先頭の全角1文字（半角は2文字）を取り出す。 */
export function headChar(s: string): string {
  const chars = Array.from(s);
  if (chars.length === 0) return "";
  const isHalf = (c: string) => /^[ -~｡-ﾟ]$/.test(c);
  if (!isHalf(chars[0])) return chars[0];
  return chars.length > 1 && isHalf(chars[1]) ? chars[0] + chars[1] : chars[0];
}

/** 区間の一覧から、描画する部品の一覧を作る。 */
export function planPieces(segments: Segment[]): Piece[] {
  const items = segments.map((s, index) => ({ s, index, a: toMin(s.start), b: toMin(s.end) }));
  const bounds = new Set<number>();
  items.forEach((it) => {
    bounds.add(it.a);
    bounds.add(it.b);
  });
  const cuts = [...bounds].sort((x, y) => x - y);
  // 重なりの時間帯の上段・下段は、先に始まる区間が上段（同じなら添字の小さい方）
  const order = [...items].sort((x, y) => x.a - y.a || x.b - y.b || x.index - y.index);
  const rank = new Map(order.map((it, i) => [it.index, i]));

  const raw: Piece[] = [];
  for (const it of items) {
    const myCuts = cuts.filter((c) => c > it.a && c < it.b);
    const edges = [it.a, ...myCuts, it.b];
    for (let i = 0; i < edges.length - 1; i++) {
      const a = edges[i];
      const b = edges[i + 1];
      const mid = (a + b) / 2;
      const others = items.filter((o) => o.index !== it.index && o.a <= mid && mid < o.b);
      let lane: Piece["lane"] = "full";
      if (others.length > 0) {
        const mineFirst = [it, ...others].sort((x, y) => (rank.get(x.index)! - rank.get(y.index)!))[0].index === it.index;
        lane = mineFirst ? "top" : "bottom";
      }
      raw.push({ key: `${it.index}-${i}`, startMin: a, endMin: b, lane, text: null, segment: it.s, index: it.index });
    }
  }

  // 文字を決める: 重なりの部品は先頭1文字。重なっていない部品は、区間の中で最も長い1つにだけ全文を書く
  const bySeg = new Map<number, Piece[]>();
  raw.forEach((p) => bySeg.set(p.index, [...(bySeg.get(p.index) ?? []), p]));
  bySeg.forEach((pieces) => {
    const fulls = pieces.filter((p) => p.lane === "full");
    const longest = fulls.sort((x, y) => y.endMin - y.startMin - (x.endMin - x.startMin))[0];
    pieces.forEach((p) => {
      if (p.lane === "full") p.text = p === longest ? p.segment.content : null;
      else p.text = headChar(p.segment.content);
    });
  });
  return raw;
}
