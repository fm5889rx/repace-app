/**
 * 【新規作成】frontend/src/lib/weekStart.ts
 * W-04（週の開始曜日の設定）の画面用の計算。サーバーには送らず、選んだ日付から即時にプレビューを作る
 * （設計書 F-09 の 5。曜日の決め方・週の求め方はサーバーと同じ）。
 */
import { addDays, md, mdWithWeekday, weekdayOf } from "./date";

const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

/** 「月曜日」の形式。 */
export function weekdayName(day: number): string {
  return `${DAY_NAMES[day]}曜日`;
}

/** S-02 の data。 */
export interface WeekStartSettings {
  week_start_day: number;
  scheduled: { effective_from: string; week_start_day: number } | null;
  selectable_from: string;
}

export interface WeekStartPreview {
  /** 選んだ日の曜日（新しい開始曜日） */
  newDay: number;
  /** 現在と同じ曜日で、予定されていた変更の取り消しになるか */
  cancelsScheduled: boolean;
  /** 現在と同じ曜日で、予定もなく、何も変わらないか */
  noChange: boolean;
  /** 切り替え前の最後の週が7日未満になるときの、その期間と日数 */
  shortWeek: { start: string; end: string; days: number } | null;
}

/**
 * 選んだ日 selected を保存したときの影響を求める。
 * 切り替え前の最後の週は、現在の開始曜日で selected の前日を含む週の開始日〜selected の前日。7日未満なら短い週。
 */
export function previewWeekStart(selected: string, settings: WeekStartSettings): WeekStartPreview {
  const newDay = weekdayOf(selected);
  const same = newDay === settings.week_start_day;
  if (same) {
    return { newDay, cancelsScheduled: settings.scheduled !== null, noChange: settings.scheduled === null, shortWeek: null };
  }
  const end = addDays(selected, -1);
  const start = addDays(end, -((weekdayOf(end) - settings.week_start_day + 7) % 7));
  const days = (weekdayOf(end) - settings.week_start_day + 7) % 7 + 1;
  return { newDay, cancelsScheduled: false, noChange: false, shortWeek: days < 7 ? { start, end, days } : null };
}

/** 予定の案内文（「11/14（土）から、毎週土曜日が週の始まりになります（予定）」）。 */
export function scheduledText(s: NonNullable<WeekStartSettings["scheduled"]>): string {
  return `${mdWithWeekday(s.effective_from).replace(" (", "（").replace(")", "）")}から、毎週${weekdayName(s.week_start_day)}が週の始まりになります（予定）`;
}

/** 「11/2〜11/6」の形式。 */
export function rangeText(start: string, end: string): string {
  return `${md(start)}〜${md(end)}`;
}
