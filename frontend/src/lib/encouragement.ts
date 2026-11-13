/**
 * 【新規作成】frontend/src/lib/encouragement.ts
 * 週の確定直後に出す「労いメッセージ」（F-14）のモック。
 * 自由記述（日記・食事・所感・行動の内容）は使わず、週の集計の数値（記録した日数、平均の睡眠時間、
 * 朝の気分・疲労感の平均）だけから、評価やダメ出しをしない、事実ベースのやさしい文を作る（100文字以内）。
 * バックエンドの実装では、同じ集計の数値を LLM API に渡して文を作り、APIキー未設定・3秒を超える待ち・
 * 失敗のときは、ここと同じ考え方の定型文に切り替える（設計書 F-14）。
 */
import type { WeekData } from "@/types/api";

export const ENCOURAGEMENT_MAX = 100;

/** 週の集計（外部へ渡してよい数値だけ）。 */
export interface WeekStats {
  recordedDays: number;
  avgSleepHours: number | null;
  avgMorningMood: number | null;
  avgFatigue: number | null;
}

const avg = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

/** 週のデータから集計の数値を作る（記録した日 = 行動かサマリーが1つでもある日）。 */
export function summarizeWeek(week: WeekData): WeekStats {
  const recorded = week.days.filter((d) => d.segments.length > 0 || d.summary !== null);
  return {
    recordedDays: recorded.length,
    avgSleepHours: avg(week.days.filter((d) => d.sleep_hours > 0).map((d) => d.sleep_hours)),
    avgMorningMood: avg(recorded.map((d) => d.summary?.morning_mood).filter((v): v is number => typeof v === "number")),
    avgFatigue: avg(recorded.map((d) => d.summary?.fatigue).filter((v): v is number => typeof v === "number")),
  };
}

/** 集計の数値に応じた、やさしい定型文（100文字以内）。 */
export function buildEncouragement(stats: WeekStats): string {
  if (stats.recordedDays === 0) {
    return "今週は記録のない週でしたが、ここまで進められました。そのときの調子に合わせて、また気が向いたときに書きましょう。おつかれさまでした。";
  }
  const parts = [`今週は${stats.recordedDays}日分の記録が残りました。`];
  if (stats.avgSleepHours !== null) parts.push(`平均の睡眠は約${stats.avgSleepHours.toFixed(1)}時間でした。`);
  parts.push("今週もおつかれさまでした。ゆっくり休んでくださいね。");
  const text = parts.join("");
  return Array.from(text).length <= ENCOURAGEMENT_MAX ? text : parts[0] + parts[parts.length - 1];
}
