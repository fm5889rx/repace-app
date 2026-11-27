/**
 * 【新規作成】frontend/src/lib/__tests__/date.test.ts
 * lib/date.ts（日付の計算・表示）のテスト。月またぎ・年またぎ・うるう日・週開始曜日の境界を見る。
 */
import { describe, expect, it } from "vitest";
import { addDays, dayOfMonth, md, mdWithWeekday, monthMatrix, reiwaHeading, weekdayJa, weekdayOf, weekStartOf } from "@/lib/date";

describe("addDays", () => {
  it("月・年・うるう日をまたいで足し引きできる", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-11-16", 0)).toBe("2026-11-16");
  });
});

describe("曜日と表示", () => {
  it("2026-11-16 は月曜", () => {
    expect(weekdayOf("2026-11-16")).toBe(1);
    expect(weekdayJa("2026-11-16")).toBe("月");
    expect(weekdayJa("2026-11-22")).toBe("日");
  });

  it("「11/3 (火)」「11/3」の形で、月日の 0 埋めをしない", () => {
    expect(mdWithWeekday("2026-11-03")).toBe("11/3 (火)");
    expect(md("2026-01-05")).toBe("1/5");
    expect(dayOfMonth("2026-11-03")).toBe(3);
  });
});

describe("weekStartOf", () => {
  it("月曜始まりでは、週の途中の日から月曜を求める。月曜当日はそのまま", () => {
    expect(weekStartOf("2026-11-19", 1)).toBe("2026-11-16");
    expect(weekStartOf("2026-11-16", 1)).toBe("2026-11-16");
    expect(weekStartOf("2026-11-22", 1)).toBe("2026-11-16");
  });

  it("日曜始まり・水曜始まりでも、前の週へ戻る", () => {
    expect(weekStartOf("2026-11-16", 0)).toBe("2026-11-15");
    expect(weekStartOf("2026-11-17", 3)).toBe("2026-11-11");
  });

  it("年をまたぐ週も求められる", () => {
    expect(weekStartOf("2027-01-01", 1)).toBe("2026-12-28");
  });
});

describe("reiwaHeading", () => {
  it("同じ月・月またぎ・年またぎの 3 通りの見出しになる", () => {
    expect(reiwaHeading("2026-11-16", "2026-11-22")).toBe("令和8年 11月");
    expect(reiwaHeading("2026-11-30", "2026-12-06")).toBe("令和8年 11,12月");
    expect(reiwaHeading("2026-12-28", "2027-01-03")).toBe("令和8年 12月 〜 令和9年 1月");
  });
});

describe("monthMatrix", () => {
  it("日曜始まりの 7 列で、月外は null になる", () => {
    const rows = monthMatrix(2026, 11); // 2026-11-01 は日曜
    expect(rows.every((r) => r.length === 7)).toBe(true);
    expect(rows[0][0]).toBe("2026-11-01");
    expect(rows.flat().filter((d) => d !== null)).toHaveLength(30);
    expect(rows.at(-1)!.at(-1)).toBeNull(); // 30 日は月曜、最終行の末尾は月外
  });

  it("月の最初が土曜なら、その行の手前が null で埋まる", () => {
    const rows = monthMatrix(2026, 8); // 2026-08-01 は土曜
    expect(rows[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(rows[0][6]).toBe("2026-08-01");
  });

  it("うるう年の 2 月は 29 日まである", () => {
    expect(monthMatrix(2028, 2).flat().filter((d) => d !== null)).toHaveLength(29);
    expect(monthMatrix(2027, 2).flat().filter((d) => d !== null)).toHaveLength(28);
  });
});
