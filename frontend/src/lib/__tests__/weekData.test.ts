/**
 * 【新規作成】frontend/src/lib/__tests__/weekData.test.ts
 * lib/weekData.ts（記録のない週の書式・日本時間の今日）と lib/unit.ts（寸法の単位）のテスト。
 * 日本時間の日付の境目（UTC では前日になる時刻）を重く見る。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mm, pt } from "@/lib/unit";
import { emptyWeek, todayInJapan } from "@/lib/weekData";

afterEach(() => vi.useRealTimers());

describe("emptyWeek", () => {
  it("開始日から 7 日分の空の日を持ち、確定していない", () => {
    const w = emptyWeek("2026-11-16");
    expect(w.end_date).toBe("2026-11-22");
    expect(w.days.map((d) => d.date)).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"]);
    expect(w.days.every((d) => d.segments.length === 0 && d.sleep_hours === 0 && d.summary === null)).toBe(true);
    expect(w).toMatchObject({ week_start_day: 1, weekly_goal: null, weekly_reflection: null, is_confirmed: false, confirmed_at: null });
  });

  it("週開始曜日を指定でき、年をまたいでも日付が正しい", () => {
    const w = emptyWeek("2026-12-28", 1);
    expect(w.end_date).toBe("2027-01-03");
    expect(w.days[4].date).toBe("2027-01-01");
    expect(emptyWeek("2026-11-15", 0).week_start_day).toBe(0);
  });

  it("呼ぶたびに別の配列を返す（共有して書き換えない）", () => {
    expect(emptyWeek("2026-11-16").days).not.toBe(emptyWeek("2026-11-16").days);
  });
});

describe("todayInJapan", () => {
  it("UTC ではまだ前日でも、日本時間の日付を返す", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T15:30:00Z")); // 日本時間では 11/23 0:30
    expect(todayInJapan()).toBe("2026-11-23");
  });

  it("日本時間の 23:59 は、その日のまま", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-23T14:59:00Z"));
    expect(todayInJapan()).toBe("2026-11-23");
  });
});

describe("mm / pt", () => {
  it("印刷時に縮められるよう、CSS 変数 --u を使った式にする", () => {
    expect(mm(10)).toBe("calc(10 * var(--u, 1mm))");
    expect(pt(1)).toBe(`calc(${0.352778} * var(--u, 1mm))`);
  });
});
