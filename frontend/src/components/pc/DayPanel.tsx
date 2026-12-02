"use client";

/**
 * 【新規作成】frontend/src/components/pc/DayPanel.tsx
 * W-03 の日パネル（シートの右横。幅 約360px。設計書 3.3）。行の日付をクリックすると、その日の入力パネルが開く。
 * 内容: 睡眠時間（自動計算・編集不可）、「行動を追加」ボタン、朝の気分（◯）・疲労感（△）・1日の気分（％）、
 * 食事（5項目と合計の残り文字数）、日記。
 * - 3つの数値はプルダウン（SelectBox）で、選択した時点で保存する。疲労感はスマホと同じ「元気の残量」で選ぶ
 *   （言葉と色はスマホと同じ。保存は疲労感の強さ＝100−残量）。
 * - 食事・日記は、入力の確定（フォーカスが外れたとき）に保存。上限を超えたら赤字でやさしい注意を出し、保存しない。
 * - 間食・飲酒は初期状態で折りたたみ（「＋ 間食・飲酒を入力する」で展開。縦の解像度が低い画面でも、日パネルを1画面に収めやすくするため）。
 *   その日に間食・飲酒の保存済みの文字がある日は、最初から展開する（W-06 と同じ）。
 * - 確定済みの週は読み取り専用。
 */
import { useEffect, useMemo, useState } from "react";
import type { DayData, DaySummary, MealKey } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { SelectBox, type SelectOption } from "@/components/common/SelectBox";
import { CountLabel, LimitedField } from "@/components/common/LimitedField";
import { BAND_COLOR, MOOD_VALUES, REMAIN_VALUES, dayMoodLabel, fatigueToRemain, remainBand, remainLabel, remainToFatigue } from "@/lib/mood";
import { DIARY_LIMIT, MEAL_LIMIT, countChars } from "@/lib/chars";
import { mdWithWeekday } from "@/lib/date";
import { CopyFromDay } from "@/components/common/CopyFromDay";

interface Props {
  day: DayData;
  /** 今日か（見出しに「今日」のバッジを出す。W-06 と同じ） */
  isToday?: boolean;
  readOnly: boolean;
  onAddActivity: () => void;
  /** 行動のポップオーバーを開いている間は、コピーを押せない */
  copyDisabled?: boolean;
  onUnsavedChange: (unsaved: boolean) => void;
}

const MEAL_ORDER: MealKey[] = ["breakfast", "lunch", "snack", "dinner", "alcohol"];
const MEAL_LABEL: Record<MealKey, string> = { breakfast: "朝食", lunch: "昼食", snack: "間食", dinner: "夕食", alcohol: "飲酒" };

export function DayPanel({ day, isToday, readOnly, onAddActivity, copyDisabled, onUnsavedChange }: Props) {
  const { saveSummary, notifySaved } = useAppStore();
  const s: DaySummary | null = day.summary;
  const [meals, setMeals] = useState<Record<MealKey, string>>({
    breakfast: s?.breakfast ?? "", lunch: s?.lunch ?? "", snack: s?.snack ?? "", dinner: s?.dinner ?? "", alcohol: s?.alcohol ?? "",
  });
  const [diary, setDiary] = useState(s?.diary ?? "");
  // 日が変わると DayPanel ごと作り直される（key）ので、初期値だけで足りる
  const [expanded, setExpanded] = useState(Boolean(s?.snack || s?.alcohol));

  const morningOpts = useMemo<SelectOption<number | null>[]>(
    () => [{ value: null, label: "未入力" }, ...MOOD_VALUES.map((v) => ({ value: v, label: `${v}` }))],
    [],
  );
  const fatigueOpts = useMemo<SelectOption<number | null>[]>(
    () => [{ value: null, label: "未入力" }, ...REMAIN_VALUES.map((r) => ({ value: r, label: remainLabel(r), mark: BAND_COLOR[remainBand(r)].fill }))],
    [],
  );
  const moodOpts = useMemo<SelectOption<number | null>[]>(
    () => [{ value: null, label: "未入力" }, ...MOOD_VALUES.map((v) => ({ value: v, label: dayMoodLabel(v) }))],
    [],
  );

  const mealTotal = MEAL_ORDER.reduce((a, k) => a + countChars(meals[k]), 0);
  const diaryCount = countChars(diary);
  const mealOver = Math.max(0, mealTotal - MEAL_LIMIT);
  const diaryOver = Math.max(0, diaryCount - DIARY_LIMIT);
  useEffect(() => {
    onUnsavedChange(mealOver > 0 || diaryOver > 0);
  }, [mealOver, diaryOver, onUnsavedChange]);

  const overFor = (key: MealKey): number => {
    let remain = mealOver;
    for (let i = MEAL_ORDER.length - 1; i >= 0; i--) {
      const k = MEAL_ORDER[i];
      const take = Math.min(remain, countChars(meals[k]));
      if (k === key) return take;
      remain -= take;
    }
    return 0;
  };

  const save = (patch: Partial<DaySummary>) => {
    if (saveSummary(day.date, patch)) notifySaved();
  };

  const mealField = (key: MealKey, nested = false) => (
    <div key={key} className={nested ? "ml-3 border-l-2 border-line pl-2" : ""}>
      <label className="mb-0.5 block text-xs text-ink">{nested ? `└ ${MEAL_LABEL[key]}（夕食に含める）` : MEAL_LABEL[key]}</label>
      <LimitedField
        ariaLabel={MEAL_LABEL[key]}
        value={meals[key]}
        onChange={(v) => setMeals((m) => ({ ...m, [key]: v }))}
        onBlur={() => { if (mealOver === 0) save({ [key]: meals[key] === "" ? null : meals[key] }); }}
        totalCount={mealTotal}
        limit={MEAL_LIMIT}
        overCount={overFor(key)}
        disabled={readOnly}
        className="text-sm"
      />
    </div>
  );

  return (
    <div className="space-y-3 p-3 text-sm">
      {/* 見出し: 選択中の日付の行（左端のアクセントバー・淡いティールの背景）と同じ色でつなぐ */}
      <div className="flex items-start justify-between gap-2 rounded-r-lg border-l-4 border-teal-deep bg-teal-50/70 px-3 py-2">
        <div className="min-w-0">
          {/* 日付と「の記録」は、どの日も同じ位置。今日のときだけ、その下に「今日」のバッジを足す
              （右のボタンで幅が狭くても、1語ずつ折り返さない） */}
          <h2 className="whitespace-nowrap text-base font-bold">
            {mdWithWeekday(day.date)}
            <span className="ml-2 font-normal text-muted">の記録</span>
          </h2>
          {isToday && <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-warm-200 px-2 py-0.5 text-[11px] font-normal text-ink">今日</span>}
          <p className="text-xs text-muted">睡眠時間 {day.sleep_hours.toFixed(1)} 時間（自動）</p>
        </div>
        {!readOnly && (
          <div className="flex shrink-0 flex-col gap-1.5">
            <button type="button" onClick={onAddActivity} className="min-h-10 rounded-lg border border-brand-600 bg-surface px-3 text-sm font-bold text-brand-700 hover:bg-brand-50">
              ＋ 行動を追加
            </button>
            <CopyFromDay date={day.date} existingCount={day.segments.length} readOnly={readOnly} disabled={copyDisabled} compact />
          </div>
        )}
      </div>

      <div>
        <div className="mb-0.5 text-xs font-bold">朝の気分（◯）</div>
        <SelectBox label="朝の気分" options={morningOpts} value={s?.morning_mood ?? null} disabled={readOnly} onChange={(v) => save({ morning_mood: v })} />
      </div>
      <div>
        <div className="mb-0.5 text-xs font-bold">疲労感（△）　元気の残量</div>
        <SelectBox
          label="疲労感（元気の残量）"
          options={fatigueOpts}
          value={s?.fatigue == null ? null : fatigueToRemain(s.fatigue)}
          disabled={readOnly}
          onChange={(v) => save({ fatigue: v === null ? null : remainToFatigue(v) })}
        />
      </div>
      <div>
        <div className="mb-0.5 text-xs font-bold">1日の気分（％）</div>
        <SelectBox label="1日の気分" options={moodOpts} value={s?.day_mood ?? null} disabled={readOnly} onChange={(v) => save({ day_mood: v })} />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-sm font-bold">食事</h3>
          <CountLabel count={mealTotal} limit={MEAL_LIMIT} />
        </div>
        <div className="space-y-1.5">
          {MEAL_ORDER.filter((k) => expanded || (k !== "snack" && k !== "alcohol")).map((k) => mealField(k, k === "alcohol"))}
        </div>
        {!expanded && !readOnly && (
          <button type="button" onClick={() => setExpanded(true)} className="mt-1.5 min-h-9 text-sm font-bold text-brand-700 hover:underline">
            ＋ 間食・飲酒を入力する
          </button>
        )}
        {mealOver > 0 && (
          <p role="status" className="mt-1.5 rounded-lg bg-warm-50 px-2 py-1.5 text-xs leading-relaxed">
            少しお腹いっぱい（70文字制限）になってしまいました。文字を少し削ってもらえると、先生に渡す紙に綺麗に収まります。
            <span className="ml-1 font-bold text-danger">（まだ保存されていません）</span>
          </p>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-sm font-bold">日記</h3>
          <CountLabel count={diaryCount} limit={DIARY_LIMIT} />
        </div>
        <LimitedField
          ariaLabel="日記"
          multiline
          minRows={3}
          value={diary}
          onChange={setDiary}
          onBlur={() => { if (diaryOver === 0) save({ diary: diary === "" ? null : diary }); }}
          totalCount={diaryCount}
          limit={DIARY_LIMIT}
          overCount={diaryOver}
          disabled={readOnly}
          className="text-sm"
        />
        {diaryOver > 0 && (
          <p role="status" className="mt-1.5 rounded-lg bg-warm-50 px-2 py-1.5 text-xs leading-relaxed">
            少し書きすぎてしまいました（90文字制限）。文字を少し削ってもらえると、先生に渡す紙に綺麗に収まります。
            <span className="ml-1 font-bold text-danger">（まだ保存されていません）</span>
          </p>
        )}
      </div>
    </div>
  );
}
