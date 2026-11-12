"use client";

/**
 * 【新規作成】frontend/src/components/common/useWeekNav.ts
 * 週・日の移動の共通ロジック（W-03・W-05・W-06）。
 * 今日（モック。日本時間）を含む週の最終日より先へは進めない（未来の週へは進めない）。
 * 確定済みの過去の週へは、いつでも戻れる。
 */
import { useMemo } from "react";
import { addDays, weekStartOf } from "@/lib/date";
import { useAppStore } from "@/store/AppStore";

export function useWeekNav(date: string) {
  const { today, user, getWeek } = useAppStore();
  const wsd = user?.week_start_day ?? 1;
  return useMemo(() => {
    const week = getWeek(date);
    const todayStart = weekStartOf(today, wsd);
    const maxDate = addDays(todayStart, 6); // 今日を含む週の最終日（入力できる最後の日）
    const prevWeekDate = addDays(week.start_date, -7);
    const nextWeekDate = addDays(week.start_date, 7);
    return {
      week,
      today,
      maxDate,
      prevWeekDate,
      nextWeekDate,
      canNextWeek: nextWeekDate <= maxDate,
      isCurrentWeek: week.start_date === todayStart,
    };
  }, [date, today, wsd, getWeek]);
}
