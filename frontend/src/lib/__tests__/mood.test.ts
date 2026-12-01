/**
 * 【新規作成】frontend/src/lib/__tests__/mood.test.ts
 * lib/mood.ts（元気の残量と疲労感の変換・帯・表示）のテスト。帯の境目の値と、往復の一致を重く見る。
 */
import { describe, expect, it } from "vitest";
import { dayMoodLabel, fatigueToRemain, MOOD_VALUES, remainBand, remainLabel, remainToFatigue, REMAIN_VALUES } from "@/lib/mood";

describe("残量と疲労感の変換", () => {
  it("100 から引いた値になり、往復で元に戻る", () => {
    expect(remainToFatigue(60)).toBe(40);
    expect(fatigueToRemain(40)).toBe(60);
    for (const v of REMAIN_VALUES) expect(fatigueToRemain(remainToFatigue(v))).toBe(v);
  });

  it("残量 0〜95 は、疲労感の 100〜5 に対応する（疲労感は 5〜100）", () => {
    expect(remainToFatigue(0)).toBe(100);
    expect(remainToFatigue(95)).toBe(5);
    expect(REMAIN_VALUES.map(remainToFatigue).sort((a, b) => a - b)).toEqual(MOOD_VALUES);
  });
});

describe("remainBand", () => {
  it("境目: 20 までが赤、25〜75 が黄、80 から緑", () => {
    expect(remainBand(0)).toBe("red");
    expect(remainBand(20)).toBe("red");
    expect(remainBand(25)).toBe("yellow");
    expect(remainBand(75)).toBe("yellow");
    expect(remainBand(80)).toBe("green");
    expect(remainBand(95)).toBe("green");
  });
});

describe("表示の文言", () => {
  it("残量は「60% ちょっと疲れた」の形", () => {
    expect(remainLabel(60)).toBe("60% ちょっと疲れた");
    expect(remainLabel(10)).toBe("10% 限界…");
    expect(remainLabel(90)).toBe("90% まだ元気");
  });

  it("1 日の気分は、顔の値だけ絵文字がつき、それ以外は % だけ", () => {
    expect(dayMoodLabel(75)).toBe("75% 🙂 良い");
    expect(dayMoodLabel(5)).toBe("5% 😢 とても悪い");
    expect(dayMoodLabel(65)).toBe("65%");
  });

  it("選べる値は 20 段階（5 刻み）", () => {
    expect(REMAIN_VALUES).toHaveLength(20);
    expect(MOOD_VALUES).toHaveLength(20);
    expect(MOOD_VALUES[0]).toBe(5);
    expect(MOOD_VALUES.at(-1)).toBe(100);
  });
});
