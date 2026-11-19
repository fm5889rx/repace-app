/**
 * 【新規作成】frontend/src/lib/segmentLayout.ts
 * 24時間グリッド（W-03・W-05）の区間の描画計画。
 * 同じ時間帯に2つの行動が重なる部分だけを上下2段に分け、その部分の行動内容は先頭の全角1文字
 * （半角は2文字）だけにする。重なっていない部分は、行動内容を区間いっぱいに表示する。
 * 長い行動の途中に別の行動が重なると、長い行動は前後の「重なっていない部分」に分かれる。
 * このとき、分かれた部分のすべてに内容を書く（1か所にしか書かないと、ほかの部分が空欄に見えて、
 * 何の行動か分からなくなる）。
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
  // 上段・下段は、区間ごとに1回だけ決める（部品ごとに決め直すと、1つの長い区間が、重なる相手によって
  // 上段と下段を行き来してしまう）。開始が早い順（同じなら終了が遅い＝長い順、それも同じなら添字順）に並べ、
  // 空いている最初の段（上段、なければ下段）に入れる。重なりは最大2つなので、2段で足りる。
  const order = [...items].sort((x, y) => x.a - y.a || y.b - x.b || x.index - y.index);
  const laneEnds: number[] = []; // 段ごとの、いま入っている区間の終了（分）
  const laneOf = new Map<number, number>();
  for (const it of order) {
    let lane = laneEnds.findIndex((end) => end <= it.a);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = it.b;
    laneOf.set(it.index, lane);
  }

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
        // 3つ以上の重なりは保存できないが、万一あっても下段に入れる
        lane = laneOf.get(it.index)! === 0 ? "top" : "bottom";
      }
      raw.push({ key: `${it.index}-${i}`, startMin: a, endMin: b, lane, text: null, segment: it.s, index: it.index });
    }
  }

  // 文字を決める: 重なりの部品は先頭1文字。重なっていない部品は、分かれたすべての部分に全文を書く
  raw.forEach((p) => {
    p.text = p.lane === "full" ? p.segment.content : headChar(p.segment.content);
  });
  return raw;
}
