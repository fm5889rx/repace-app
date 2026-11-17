/**
 * 【新規作成】frontend/src/mocks/rePaceMockData.ts
 * 先行 UI 実装用のモックデータ。バックエンドにはつながず、画面だけで動かす。
 * 形は docs/設計書.md の R-01（週の取得）・A-04（ユーザー情報）に合わせている（src/types/api.ts）。
 *
 * シナリオ（DevTools で切り替える）:
 *  - standard: 11/2〜11/8 の週に数日分の記録がある通常の状態（前の週は確定済み）
 *  - empty:    記録が何もない状態（初めて使うときの空の書式）
 *  - heavy:    全日が最大入力（日記90文字・食事70文字・目標40文字・所感250文字）。A4 1ページの自動縮小を確かめる
 *  - overlap:  同じ時間帯の重なる行動が多い状態（上下2段の描画を確かめる）
 */
import type { DaySummary, Segment, UserData, WeekData } from "@/types/api";
import { addDays } from "@/lib/date";
import { sleepHoursOf } from "@/lib/time";

export type ScenarioName = "standard" | "empty" | "heavy" | "overlap";

export const SCENARIO_LABELS: Record<ScenarioName, string> = {
  standard: "標準（数日分の記録あり）",
  empty: "空（記録なし）",
  heavy: "最大入力（A4 1ページの縮小確認）",
  overlap: "重なる行動が多い",
};

/** モックの「今日」の候補。11/8 は週の最終日で、週の確定ボタンを押せる。 */
export const MOCK_TODAY_OPTIONS: { value: string; label: string }[] = [
  { value: "2026-11-04", label: "11/4（水）週の途中" },
  { value: "2026-11-08", label: "11/8（日）週の最終日" },
];

/** 招待コード（検証用の固定値。設計書 5.1 の A-05）。 */
export const MOCK_ACTIVATION_CODE = "REPACE2026";

/** モックのログインユーザー。 */
export const MOCK_USER: UserData = {
  id: "01m7eccadvq6petshd4sy4p985",
  name: "山田 太郎",
  email: "taro@example.com",
  week_start_day: 1,
  has_premium_access: false,
  doctor_memo: null,
};

/** 行動の選択肢（クイックタグ）。睡眠を先頭に固定し、残りは利用回数の多い順。 */
export interface Preset {
  name: string;
  is_sleep: boolean;
  usage_count: number;
}

export const INITIAL_PRESETS: Preset[] = [
  { name: "睡眠", is_sleep: true, usage_count: 12 },
  { name: "食事", is_sleep: false, usage_count: 9 },
  { name: "入浴", is_sleep: false, usage_count: 7 },
  { name: "散歩", is_sleep: false, usage_count: 6 },
  { name: "家事", is_sleep: false, usage_count: 5 },
  { name: "TV", is_sleep: false, usage_count: 3 },
  { name: "リワーク", is_sleep: false, usage_count: 2 },
  { name: "読書", is_sleep: false, usage_count: 2 },
  { name: "通院", is_sleep: false, usage_count: 1 },
];

function seg(start: string, end: string, content: string, is_sleep = false, is_highlight = false): Segment {
  return { start, end, content, is_sleep, is_highlight };
}

function summary(p: Partial<DaySummary>): DaySummary {
  return {
    morning_mood: null,
    fatigue: null,
    day_mood: null,
    breakfast: null,
    lunch: null,
    snack: null,
    dinner: null,
    alcohol: null,
    diary: null,
    ...p,
  };
}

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

/** 週のデータに、日ごとの記録を差し込む（睡眠時間は区間から計算する）。 */
function fill(week: WeekData, days: Record<number, { segments: Segment[]; summary: DaySummary | null }>): WeekData {
  week.days = week.days.map((d, i) =>
    days[i]
      ? { ...d, segments: days[i].segments, summary: days[i].summary, sleep_hours: sleepHoursOf(days[i].segments) }
      : d,
  );
  return week;
}

/** 標準シナリオ。11/2〜11/8 に3日分の記録、前の週（10/26〜11/1）は確定済み。 */
function standardWeeks(): Record<string, WeekData> {
  const cur = fill(emptyWeek("2026-11-02"), {
    0: {
      segments: [
        seg("00:00", "07:30", "睡眠", true),
        seg("09:00", "09:30", "診察", false, true),
        seg("12:00", "13:00", "食事"),
        seg("15:00", "16:00", "散歩"),
        seg("23:00", "24:00", "睡眠", true),
      ],
      summary: summary({
        morning_mood: 50, fatigue: 40, day_mood: 50,
        breakfast: "なし", lunch: "カレースパ", dinner: "豚しゃぶ", alcohol: "ビール500",
        diary: "ネットスーパーで買い物をした",
      }),
    },
    1: {
      segments: [
        seg("00:00", "07:30", "睡眠", true),
        seg("09:00", "09:30", "診察", false, true),
        seg("09:15", "10:30", "TV"),
        seg("12:00", "13:00", "食事"),
        seg("23:00", "24:00", "睡眠", true),
      ],
      summary: summary({
        morning_mood: 55, fatigue: 60, day_mood: 75,
        breakfast: "なし", lunch: "カレースパ", dinner: "豚しゃぶ", alcohol: "ビール500",
        diary: "午前は集中できた。午後は少し疲れたが、夕方に散歩できた",
      }),
    },
    2: {
      segments: [
        seg("00:00", "06:30", "睡眠", true),
        seg("07:00", "08:00", "家事"),
        seg("19:00", "20:00", "入浴"),
        seg("23:30", "24:00", "睡眠", true),
      ],
      summary: summary({
        morning_mood: 65, fatigue: 35, day_mood: 65,
        breakfast: "トースト", lunch: "うどん", dinner: "焼き魚",
        diary: "リワークで運動した",
      }),
    },
  });
  cur.weekly_goal = "なるべく勉強に集中する";

  const prev = fill(emptyWeek("2026-10-26"), {
    0: { segments: [seg("00:00", "07:00", "睡眠", true), seg("10:00", "11:00", "散歩")], summary: summary({ morning_mood: 45, fatigue: 55, day_mood: 50, diary: "ゆっくり過ごした" }) },
    1: { segments: [seg("00:00", "06:30", "睡眠", true), seg("13:00", "15:00", "リワーク")], summary: summary({ morning_mood: 50, fatigue: 50, day_mood: 50, diary: "リワークに参加" }) },
    2: { segments: [seg("00:00", "07:30", "睡眠", true)], summary: summary({ morning_mood: 60, fatigue: 40, day_mood: 75, diary: "よく眠れた" }) },
    3: { segments: [seg("00:00", "08:00", "睡眠", true), seg("12:00", "13:00", "食事")], summary: summary({ morning_mood: 55, fatigue: 45, day_mood: 50 }) },
    4: { segments: [seg("00:00", "07:00", "睡眠", true)], summary: summary({ morning_mood: 40, fatigue: 65, day_mood: 25, diary: "少し体が重い" }) },
    5: { segments: [seg("00:00", "09:00", "睡眠", true)], summary: summary({ morning_mood: 50, fatigue: 50, day_mood: 50 }) },
    6: { segments: [seg("00:00", "08:00", "睡眠", true), seg("14:00", "15:00", "家事")], summary: summary({ morning_mood: 55, fatigue: 45, day_mood: 75 }) },
  });
  prev.weekly_goal = "生活リズムを整える";
  prev.weekly_reflection = "夜更かしをしない日は朝の気分が良かった。来週も続けたい。";
  prev.is_confirmed = true;
  prev.confirmed_at = "2026-11-02T09:10:00+09:00";

  return { [cur.start_date]: cur, [prev.start_date]: prev };
}

/** 全日が最大入力の週（A4 1ページの自動縮小の確認用）。 */
function heavyWeeks(): Record<string, WeekData> {
  const diary = "あ".repeat(80) + "いろはにほへと"; // 90 文字ちょうど
  // 食事は5項目の合計が70文字ちょうど（1項目14文字×5）
  const meals = { breakfast: "パンとコーヒーとヨーグルトと", lunch: "カレースパゲティとサラダとス", snack: "クッキーとチョコレートとお茶", dinner: "豚しゃぶとサラダとごはんと味", alcohol: "ビールとハイボールを少しだけ" };
  const days: Record<number, { segments: Segment[]; summary: DaySummary }> = {};
  for (let i = 0; i < 7; i++) {
    days[i] = {
      segments: [
        seg("00:00", "07:00", "睡眠", true),
        seg("08:00", "09:00", "家事"),
        seg("12:00", "13:00", "食事"),
        seg("15:00", "16:30", "散歩"),
        seg("23:00", "24:00", "睡眠", true),
      ],
      summary: summary({ morning_mood: 50 + i * 5, fatigue: 30 + i * 8, day_mood: 75, ...meals, diary }),
    };
  }
  const cur = fill(emptyWeek("2026-11-02"), days);
  cur.weekly_goal = "毎日少しずつ勉強を進めて、生活のリズムを整え、朝は決まった時間に起きて散歩をして、夜は早めに休む。".slice(0, 40);
  cur.weekly_reflection = "今週は、朝の気分が上がらない日が多かったが、散歩をした日は夕方に気分が軽くなった。".repeat(3).slice(0, 250);
  return { [cur.start_date]: cur };
}

/** 重なる行動が多い週（上下2段の描画の確認用）。 */
function overlapWeeks(): Record<string, WeekData> {
  const cur = fill(emptyWeek("2026-11-02"), {
    0: { segments: [seg("00:00", "07:30", "睡眠", true), seg("09:00", "10:30", "TV"), seg("09:30", "10:00", "食事"), seg("12:00", "13:30", "読書"), seg("12:30", "13:00", "食事")], summary: summary({ morning_mood: 50, fatigue: 40, day_mood: 50 }) },
    1: { segments: [seg("00:00", "08:00", "睡眠", true), seg("08:00", "09:00", "家事"), seg("08:30", "09:30", "tv".toUpperCase()), seg("14:00", "15:00", "散歩"), seg("14:15", "14:45", "Podcast")], summary: summary({ morning_mood: 55, fatigue: 50, day_mood: 50 }) },
    2: { segments: [seg("00:00", "06:00", "睡眠", true), seg("10:00", "12:00", "家事"), seg("11:00", "11:30", "電話", false, true), seg("11:15", "11:45", "メモ")], summary: summary({ morning_mood: 60, fatigue: 45, day_mood: 75 }) },
  });
  return { [cur.start_date]: cur };
}

/** シナリオに応じた週のデータ一式（週の開始日 → 週）。 */
export function buildScenario(name: ScenarioName): Record<string, WeekData> {
  switch (name) {
    case "empty":
      return {};
    case "heavy":
      return heavyWeeks();
    case "overlap":
      return overlapWeeks();
    default:
      return standardWeeks();
  }
}
