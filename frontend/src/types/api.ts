/**
 * 【新規作成】frontend/src/types/api.ts
 * API のレスポンス・リクエストの型。docs/設計書.md の 5 章（R-01 週の取得、A-04 ユーザー情報など）の
 * 形式に厳密に合わせる。API をつなぐときは、この型のまま fetch の結果を受けられる。
 */

/** A-01・A-02・A-04 の data（ユーザー情報）。 */
export interface UserData {
  id: string; // ULID（26文字）
  name: string;
  email: string;
  week_start_day: number; // 0=日〜6=土
  has_premium_access: boolean; // PDF の印刷・保存を使えるか（アクティベーション済みか）
  doctor_memo: string | null; // 診察メモ（F-12。500文字以内。W-05 の印刷には載せない）
  week_start_selectable_from?: string; // P（W-04 で選べる最初の日。A-04 が返す）
}

/** 行動の区間（R-01 の segments の要素）。時刻は "HH:MM"（15分刻み、終了は "24:00" まで）。 */
export interface Segment {
  start: string;
  end: string;
  content: string;
  is_sleep: boolean;
  is_highlight: boolean;
}

/** 日次サマリー（R-01 の summary）。未入力の項目は null。 */
export interface DaySummary {
  morning_mood: number | null; // 朝の気分（◯）5〜100 の5刻み
  fatigue: number | null; // 疲労感（△）の強さ 5〜100 の5刻み（元気の残量ではない）
  day_mood: number | null; // 1日の気分（％）5〜100 の5刻み
  breakfast: string | null;
  lunch: string | null;
  snack: string | null;
  dinner: string | null;
  alcohol: string | null;
  diary: string | null;
}

/** R-01 の days の要素。 */
export interface DayData {
  date: string; // YYYY-MM-DD
  segments: Segment[];
  sleep_hours: number;
  summary: DaySummary | null;
}

/** R-01 の data（週の全データ）。 */
export interface WeekData {
  start_date: string;
  end_date: string;
  week_start_day: number;
  weekly_goal: string | null;
  weekly_reflection: string | null;
  is_confirmed: boolean;
  confirmed_at: string | null;
  days: DayData[];
}

/** R-01 のレスポンス全体。 */
export interface WeekResponse {
  data: WeekData;
}

/** 食事の5項目のキー（F-04）。 */
export type MealKey = "breakfast" | "lunch" | "snack" | "dinner" | "alcohol";

/** A-01・A-02・A-04 のレスポンス（`data` の中がユーザー情報）。 */
export interface UserResponse {
  data: UserData;
}

/** P-01・R-05 の行動の選択肢（クイックタグ）。睡眠は is_sleep が true。 */
export interface ActivityPreset {
  id: string;
  label: string;
  is_sleep: boolean;
  use_count: number;
}

/** R-09 のレスポンスの data（労いメッセージ。AI が使えないときは定型文で source が fallback）。 */
export interface Encouragement {
  message: string;
  source: "ai" | "fallback";
}
