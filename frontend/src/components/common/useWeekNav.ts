"use client";

/**
 * 【新規作成】frontend/src/components/common/useWeekNav.ts
 * 週・日の移動の共通ロジック（W-03・W-05・W-06）。
 * 今日（日本時間）を含む週の最終日より先へは進めない（未来の週へは進めない）。
 * 週を移ったとき、その週が今日を含む週なら、週の開始日ではなく今日を選ぶ（entryDate。Ver.1.1.0・Q-121）。
 * 確定済みの過去の週へは、いつでも戻れる。
 * 週開始曜日を変えた直前の週は 7 日より短いので、「前の週・次の週」は、日付に 7 日を足し引きせず、
 * 今の週の終了日の翌日（次）と、前の週の開始日をサーバーに聞いて求める（短い週を飛ばさない。Ver.1.0.30）。
 */
import { useMemo } from "react";
import { addDays, weekStartOf } from "@/lib/date";
import { useAppStore } from "@/store/AppStore";

export function useWeekNav(date: string) {
  const { today, user, getWeek, loadWeek } = useAppStore();
  const wsd = user?.week_start_day ?? 1;
  return useMemo(() => {
    const week = getWeek(date);
    const todayStart = weekStartOf(today, wsd);
    const maxDate = addDays(todayStart, 6); // 今日を含む週の最終日（入力できる最後の日）
    // 次の週の最初の日 = 今の週の終了日の翌日（週が短くても、ちょうど次の週の初日になる）
    const nextWeekDate = addDays(week.end_date, 1);
    // 前の週の最初の日。前の週の最終日（今の週の開始日の前日）を含む週をサーバーから取って、その開始日を返す
    const prevWeekStart = async (): Promise<string> => {
      const lastDay = addDays(week.start_date, -1);
      try {
        return (await loadWeek(lastDay)).start_date;
      } catch {
        return lastDay; // 取れなかったときは、前の週の最終日へ移る（どの日でも、その週が表示される）
      }
    };
    // 週を移ったときに最初に選ぶ日: 今日を含む週なら今日、それ以外は渡された日のまま
    const entryDate = (d: string): string => (d >= todayStart && d <= maxDate ? today : d);
    return {
      week,
      entryDate,
      today,
      maxDate,
      prevWeekStart,
      nextWeekDate,
      canNextWeek: nextWeekDate <= maxDate,
      isCurrentWeek: week.start_date === todayStart,
    };
  }, [date, today, wsd, getWeek, loadWeek]);
}
