/**
 * 【新規作成】frontend/src/lib/__tests__/time.test.ts
 * lib/time.ts（時刻と分の変換・区間の整列・隙間・重なりの上限・表示用の文言）のテスト。異常系・境界を重く見る。
 */
import { describe, expect, it } from "vitest";
import type { Segment } from "@/types/api";
import {
  defaultEnd,
  defaultStart,
  durationLabel,
  endOptionsAfter,
  exceedsOverlapLimit,
  gapsOf,
  rangeLabel,
  sleepHoursOf,
  sortSegments,
  START_OPTIONS,
  toMin,
  toTime,
} from "@/lib/time";

const seg = (start: string, end: string, extra: Partial<Segment> = {}): Segment => ({
  start,
  end,
  content: "行動",
  is_sleep: false,
  is_highlight: false,
  ...extra,
});

describe("toMin / toTime", () => {
  it("24:00 は 1440 分になり、往復で元に戻る", () => {
    expect(toMin("24:00")).toBe(1440);
    expect(toTime(1440)).toBe("24:00");
    for (const t of ["00:00", "09:05", "23:45"]) expect(toTime(toMin(t))).toBe(t);
  });

  it("開始時刻の選択肢は 00:00〜23:45 の 96 個", () => {
    expect(START_OPTIONS).toHaveLength(96);
    expect(START_OPTIONS[0]).toBe("00:00");
    expect(START_OPTIONS.at(-1)).toBe("23:45");
  });
});

describe("endOptionsAfter", () => {
  it("開始より後だけを 24:00 まで並べる（開始と同じ時刻は含まない）", () => {
    const list = endOptionsAfter("23:00");
    expect(list).toEqual(["23:15", "23:30", "23:45", "24:00"]);
    expect(list).not.toContain("23:00");
  });

  it("開始が 23:45 なら 24:00 だけ", () => {
    expect(endOptionsAfter("23:45")).toEqual(["24:00"]);
  });
});

describe("sortSegments", () => {
  it("開始が早い順、同じなら終了が早い順に並べ、元の配列は変えない", () => {
    const src = [seg("10:00", "11:00"), seg("09:00", "12:00"), seg("09:00", "10:00")];
    const sorted = sortSegments(src);
    expect(sorted.map((s) => `${s.start}-${s.end}`)).toEqual(["09:00-10:00", "09:00-12:00", "10:00-11:00"]);
    expect(src[0].start).toBe("10:00");
  });
});

describe("sleepHoursOf", () => {
  it("睡眠の区間だけを足して、小数 1 位に丸める", () => {
    expect(sleepHoursOf([seg("00:00", "07:30", { is_sleep: true }), seg("22:00", "24:00", { is_sleep: true }), seg("08:00", "09:00")])).toBe(9.5);
  });

  it("睡眠がなければ 0", () => {
    expect(sleepHoursOf([])).toBe(0);
    expect(sleepHoursOf([seg("08:00", "09:00")])).toBe(0);
  });

  it("15 分刻みの端数（6 時間 45 分）は 6.8 に丸める", () => {
    expect(sleepHoursOf([seg("00:00", "06:45", { is_sleep: true })])).toBe(6.8);
  });
});

describe("gapsOf", () => {
  it("区間がなければ 1 日ぜんぶが隙間", () => {
    expect(gapsOf([])).toEqual([{ start: 0, end: 1440 }]);
  });

  it("1 日をぴったり埋めれば隙間はない", () => {
    expect(gapsOf([seg("00:00", "12:00"), seg("12:00", "24:00")])).toEqual([]);
  });

  it("前後と間の隙間を返す。重なる区間は連結して数える", () => {
    const gaps = gapsOf([seg("09:00", "11:00"), seg("10:00", "12:00"), seg("13:00", "14:00")]);
    expect(gaps).toEqual([
      { start: 0, end: 540 },
      { start: 720, end: 780 },
      { start: 840, end: 1440 },
    ]);
  });

  it("順番がばらばらでも同じ結果になる", () => {
    expect(gapsOf([seg("13:00", "14:00"), seg("09:00", "11:00")])).toEqual(gapsOf([seg("09:00", "11:00"), seg("13:00", "14:00")]));
  });
});

describe("exceedsOverlapLimit", () => {
  it("重なりが 2 つまでなら false", () => {
    expect(exceedsOverlapLimit([])).toBe(false);
    expect(exceedsOverlapLimit([seg("09:00", "12:00"), seg("10:00", "11:00")])).toBe(false);
  });

  it("端が接するだけ（9-10 と 10-11）は重なりに数えない", () => {
    expect(exceedsOverlapLimit([seg("09:00", "10:00"), seg("10:00", "11:00"), seg("10:00", "12:00")])).toBe(false);
  });

  it("3 つが同じ時間帯に重なると true", () => {
    expect(exceedsOverlapLimit([seg("09:00", "12:00"), seg("10:00", "11:00"), seg("10:30", "11:30")])).toBe(true);
  });

  it("2 つずつ連なる重なりは、3 つ同時にならなければ false", () => {
    expect(exceedsOverlapLimit([seg("09:00", "11:00"), seg("10:00", "12:00"), seg("11:00", "13:00")])).toBe(false);
  });
});

describe("defaultStart / defaultEnd", () => {
  it("隙間の開始が指定されればそれを使う（0 分でも使う）", () => {
    expect(defaultStart([seg("09:00", "10:00")], 0)).toBe("00:00");
    expect(defaultStart([seg("09:00", "10:00")], 600)).toBe("10:00");
  });

  it("区間がなければ 00:00、あれば最後の終了。24:00 で終わっていれば 00:00", () => {
    expect(defaultStart([])).toBe("00:00");
    expect(defaultStart([seg("09:00", "10:00"), seg("08:00", "11:30")])).toBe("11:30");
    expect(defaultStart([seg("20:00", "24:00")])).toBe("00:00");
  });

  it("終了の初期値は開始の 15 分後。23:45 なら 24:00 を超えない", () => {
    expect(defaultEnd("09:00")).toBe("09:15");
    expect(defaultEnd("23:45")).toBe("24:00");
    expect(defaultEnd("24:00")).toBe("24:00");
  });
});

describe("durationLabel / rangeLabel", () => {
  it("分・時間・時間と分の形で表す", () => {
    expect(durationLabel(45)).toBe("45分");
    expect(durationLabel(120)).toBe("2時間");
    expect(durationLabel(90)).toBe("1時間30分");
    expect(durationLabel(0)).toBe("0分");
  });

  it("範囲は 開始〜終了（所要時間）", () => {
    expect(rangeLabel(540, 630)).toBe("09:00〜10:30（1時間30分）");
    expect(rangeLabel(1425, 1440)).toBe("23:45〜24:00（15分）");
  });
});
