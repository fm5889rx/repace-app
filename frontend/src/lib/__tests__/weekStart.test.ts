/**
 * 【新規作成】frontend/src/lib/__tests__/weekStart.test.ts
 * lib/weekStart.ts（週の開始曜日の変更プレビュー）のテスト。
 * 同じ曜日（変更なし・予定の取り消し）、短い週ができる場合とできない場合、年またぎを重く見る。
 */
import { describe, expect, it } from "vitest";
import { previewWeekStart, rangeText, scheduledText, weekdayName, type WeekStartSettings } from "@/lib/weekStart";

const base = (over: Partial<WeekStartSettings> = {}): WeekStartSettings => ({
  week_start_day: 1, // 月曜始まり
  scheduled: null,
  selectable_from: "2026-11-01",
  ...over,
});

describe("previewWeekStart", () => {
  it("今と同じ曜日を選び、予定もなければ「変更なし」", () => {
    const p = previewWeekStart("2026-11-23", base()); // 月曜
    expect(p).toMatchObject({ newDay: 1, noChange: true, cancelsScheduled: false, shortWeek: null });
  });

  it("今と同じ曜日を選び、予定があれば「予定の取り消し」", () => {
    const p = previewWeekStart("2026-11-23", base({ scheduled: { effective_from: "2026-11-28", week_start_day: 6 } }));
    expect(p).toMatchObject({ noChange: false, cancelsScheduled: true, shortWeek: null });
  });

  it("土曜に変えると、直前の週が 5 日の短い週になる", () => {
    const p = previewWeekStart("2026-11-28", base()); // 土曜。前日の金曜が最後
    expect(p.shortWeek).toEqual({ start: "2026-11-23", end: "2026-11-27", days: 5 });
    expect(p.newDay).toBe(6);
  });

  it("日曜に変えると、直前の週は 6 日になる（月〜土）", () => {
    const p = previewWeekStart("2026-11-29", base());
    expect(p.shortWeek).toEqual({ start: "2026-11-23", end: "2026-11-28", days: 6 });
  });

  it("火曜に変えると、直前の週は月曜 1 日だけになる", () => {
    const p = previewWeekStart("2026-11-24", base());
    expect(p.shortWeek).toEqual({ start: "2026-11-23", end: "2026-11-23", days: 1 });
  });

  it("年をまたぐ短い週も求められる", () => {
    const p = previewWeekStart("2027-01-02", base()); // 土曜
    expect(p.shortWeek).toEqual({ start: "2026-12-28", end: "2027-01-01", days: 5 });
  });
});

describe("表示の文言", () => {
  it("曜日名・予定の案内・期間", () => {
    expect(weekdayName(0)).toBe("日曜日");
    expect(weekdayName(6)).toBe("土曜日");
    expect(scheduledText({ effective_from: "2026-11-28", week_start_day: 6 })).toBe("11/28（土）から、毎週土曜日が週の始まりになります（予定）");
    expect(rangeText("2026-11-02", "2026-11-06")).toBe("11/2〜11/6");
  });
});
