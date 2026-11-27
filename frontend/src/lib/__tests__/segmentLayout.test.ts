/**
 * 【新規作成】frontend/src/lib/__tests__/segmentLayout.test.ts
 * lib/segmentLayout.ts（24 時間グリッドの描画計画）のテスト。
 * 重なりの段（上段・下段）、重なる部分の先頭 1 文字、長い行動が分かれたときの全部分への内容の表示を確かめる。
 */
import { describe, expect, it } from "vitest";
import type { Segment } from "@/types/api";
import { headChar, planPieces } from "@/lib/segmentLayout";

const seg = (start: string, end: string, content: string): Segment => ({ start, end, content, is_sleep: false, is_highlight: false });

describe("headChar", () => {
  it("全角は 1 文字、半角は 2 文字を取り出す", () => {
    expect(headChar("散歩")).toBe("散");
    expect(headChar("walk")).toBe("wa");
    expect(headChar("a")).toBe("a");
    expect(headChar("aあ")).toBe("a");
  });

  it("空文字は空、絵文字は壊さず 1 文字", () => {
    expect(headChar("")).toBe("");
    expect(headChar("😀ab")).toBe("😀");
  });
});

describe("planPieces", () => {
  it("区間がなければ部品もない", () => {
    expect(planPieces([])).toEqual([]);
  });

  it("重ならない区間は、行全体に全文を書く", () => {
    const pieces = planPieces([seg("09:00", "10:00", "散歩"), seg("10:00", "11:00", "読書")]);
    expect(pieces.map((p) => [p.lane, p.text])).toEqual([
      ["full", "散歩"],
      ["full", "読書"],
    ]);
  });

  it("端が接するだけの区間は重なりとして扱わない", () => {
    expect(planPieces([seg("09:00", "10:00", "A"), seg("10:00", "11:00", "B")]).every((p) => p.lane === "full")).toBe(true);
  });

  it("重なる部分は上下 2 段に分け、先頭 1 文字だけにする", () => {
    const pieces = planPieces([seg("09:00", "11:00", "リワーク"), seg("10:00", "12:00", "散歩")]);
    const overlapA = pieces.find((p) => p.index === 0 && p.startMin === 600)!;
    const overlapB = pieces.find((p) => p.index === 1 && p.startMin === 600)!;
    expect([overlapA.lane, overlapB.lane].sort()).toEqual(["bottom", "top"]);
    expect(overlapA.text).toBe("リ");
    expect(overlapB.text).toBe("散");
  });

  it("長い行動の途中に別の行動が重なると、前後の部分すべてに全文を書く", () => {
    const pieces = planPieces([seg("09:00", "15:00", "リワーク"), seg("11:00", "12:00", "休憩")]);
    const long = pieces.filter((p) => p.index === 0);
    expect(long).toHaveLength(3);
    expect(long.map((p) => p.lane)).toEqual(["full", expect.stringMatching(/top|bottom/), "full"]);
    expect(long[0].text).toBe("リワーク");
    expect(long[2].text).toBe("リワーク");
    expect(long[1].text).toBe("リ");
  });

  it("同じ区間は、重なる相手が変わっても同じ段にとどまる", () => {
    const pieces = planPieces([seg("08:00", "14:00", "長い"), seg("09:00", "10:00", "甲"), seg("11:00", "12:00", "乙")]);
    const lanes = pieces.filter((p) => p.index === 0 && p.lane !== "full").map((p) => p.lane);
    expect(new Set(lanes).size).toBe(1);
  });

  it("元の区間の添字と区間を、部品に持たせる（クリックで編集するため）", () => {
    const segs = [seg("09:00", "10:00", "A"), seg("11:00", "12:00", "B")];
    const pieces = planPieces(segs);
    expect(pieces.map((p) => p.index)).toEqual([0, 1]);
    expect(pieces[1].segment).toBe(segs[1]);
  });
});
