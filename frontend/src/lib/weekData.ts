/**
 * 【新規作成】frontend/src/lib/weekData.ts
 * 週のデータの下ごしらえ。R-01 の応答が届く前に画面へ渡す、記録のない週（空の書式）を作る。
 */
import { addDays } from "@/lib/date";
import type { WeekData } from "@/types/api";

/** 記録のない週（空の書式）。 */
export function emptyWeek(startDate: string, weekStartDay = 1): WeekData {
  return {
    start_date: startDate,
    end_date: addDays(startDate, 6),
    week_start_day: weekStartDay,
    weekly_goal: null,
    weekly_reflection: null,
    is_confirmed: false,
    confirmed_at: null,
    days: Array.from({ length: 7 }, (_, i) => ({
      date: addDays(startDate, i),
      segments: [],
      sleep_hours: 0,
      summary: null,
    })),
  };
}

/** 日本時間（Asia/Tokyo）の今日（YYYY-MM-DD）。 */
export function todayInJapan(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
}
