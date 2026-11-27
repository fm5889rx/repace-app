/**
 * 【新規作成】frontend/src/lib/__tests__/chars.test.ts
 * lib/chars.ts（文字数の数え方・上限の分割・枠線の色）のテスト。
 * 文字数は、サーバー（mb_strlen）と同じコードポイントで数えること、絵文字を壊さないことを重く見る。
 */
import { describe, expect, it } from "vitest";
import { borderColorFor, countChars, splitOver } from "@/lib/chars";

describe("countChars", () => {
  it("null・undefined・空文字は 0", () => {
    expect(countChars(null)).toBe(0);
    expect(countChars(undefined)).toBe(0);
    expect(countChars("")).toBe(0);
  });

  it("絵文字（サロゲートペア）を 1 文字と数える。length とは違う", () => {
    expect("😀".length).toBe(2);
    expect(countChars("😀")).toBe(1);
    expect(countChars("a😀あ")).toBe(3);
    expect(countChars("😀".repeat(50))).toBe(50);
  });

  it("結合文字は、サーバーと同じくコードポイントで数える", () => {
    expect(countChars("é")).toBe(2);
  });
});

describe("splitOver", () => {
  it("上限までとそれを超えた分に分ける", () => {
    expect(splitOver("あいうえお", 3)).toEqual({ ok: "あいう", over: "えお" });
  });

  it("上限以内なら over は空", () => {
    expect(splitOver("あい", 3)).toEqual({ ok: "あい", over: "" });
    expect(splitOver("あいう", 3)).toEqual({ ok: "あいう", over: "" });
    expect(splitOver("", 3)).toEqual({ ok: "", over: "" });
  });

  it("絵文字の途中で切らない", () => {
    expect(splitOver("😀😀😀", 2)).toEqual({ ok: "😀😀", over: "😀" });
  });
});

describe("borderColorFor", () => {
  it("少ないあいだは緑、上限では赤", () => {
    expect(borderColorFor(0, 70)).toBe("rgb(22, 142, 68)");
    expect(borderColorFor(70, 70)).toBe("rgb(220, 38, 38)");
  });

  it("上限を超えても赤のまま（それ以上は変化しない）", () => {
    expect(borderColorFor(200, 70)).toBe("rgb(220, 38, 38)");
  });

  it("5/12 までは緑のまま、そこから黄色へ連続して変わる", () => {
    expect(borderColorFor(29, 70)).toBe("rgb(22, 142, 68)");
    expect(borderColorFor(40, 70)).not.toBe("rgb(22, 142, 68)");
  });

  it("どの文字数でも rgb(…) の形で返る", () => {
    for (let n = 0; n <= 100; n += 5) expect(borderColorFor(n, 90)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  });
});
