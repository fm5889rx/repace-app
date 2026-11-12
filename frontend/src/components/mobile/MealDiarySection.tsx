"use client";

/**
 * 【新規作成】frontend/src/components/mobile/MealDiarySection.tsx
 * W-06 の食事・日記の領域（F-04）。
 * - 朝食・昼食・夕食だけを初期表示し、間食・飲酒は折りたたむ（「＋ 間食・飲酒を記録する」で展開）。
 *   データのある日は最初から展開する。飲酒は夕食の入力欄の直下にまとめる。
 * - 食事は5項目の合計70文字、日記は90文字。入力中に残り文字数を出し、枠線の色が緑→黄→赤へ変わる。
 * - 上限を超えてもロックしない。超えた文字を赤字にし、やさしいメッセージを出し、保存しない。
 * - 保存は入力の確定（フォーカスが外れたとき）。上限以内なら保存して「保存しました」を出す。
 * 親へ「上限を超えたまま」の状態を伝える（日・週・画面を移動するときの未保存の確認に使う）。
 */
import { useEffect, useState } from "react";
import type { DaySummary, MealKey } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { CountLabel, LimitedField } from "@/components/common/LimitedField";
import { DIARY_LIMIT, MEAL_LIMIT, countChars } from "@/lib/chars";

interface Props {
  date: string;
  summary: DaySummary | null;
  readOnly: boolean;
  /** 上限を超えて保存されていない入力があるか（親が移動の確認に使う） */
  onUnsavedChange: (unsaved: boolean) => void;
}

const MEAL_ORDER: MealKey[] = ["breakfast", "lunch", "snack", "dinner", "alcohol"];
const MEAL_LABEL: Record<MealKey, string> = { breakfast: "朝食", lunch: "昼食", snack: "間食", dinner: "夕食", alcohol: "飲酒" };

export function MealDiarySection({ date, summary, readOnly, onUnsavedChange }: Props) {
  const { saveSummary, notify } = useAppStore();
  const [meals, setMeals] = useState<Record<MealKey, string>>({
    breakfast: summary?.breakfast ?? "", lunch: summary?.lunch ?? "", snack: summary?.snack ?? "",
    dinner: summary?.dinner ?? "", alcohol: summary?.alcohol ?? "",
  });
  const [diary, setDiary] = useState(summary?.diary ?? "");
  // 間食・飲酒にデータがある日は最初から展開する。展開した日は、その画面を表示している間は展開したまま
  const [expanded, setExpanded] = useState(Boolean(summary?.snack || summary?.alcohol));

  const mealTotal = MEAL_ORDER.reduce((a, k) => a + countChars(meals[k]), 0);
  const diaryCount = countChars(diary);
  const mealOver = Math.max(0, mealTotal - MEAL_LIMIT);
  const diaryOver = Math.max(0, diaryCount - DIARY_LIMIT);

  // 上限を超えているあいだは「未保存」として親に伝える
  useEffect(() => {
    onUnsavedChange(mealOver > 0 || diaryOver > 0);
  }, [mealOver, diaryOver, onUnsavedChange]);

  /** 超えた文字数を、後ろの項目から順に割り当てる（夕食・飲酒の側が赤くなる）。 */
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

  const commitMeal = (key: MealKey) => {
    if (mealOver > 0) return; // 上限を超えている間は保存しない
    saveSummary(date, { [key]: meals[key] === "" ? null : meals[key] });
    notify("保存しました");
  };
  const commitDiary = () => {
    if (diaryOver > 0) return;
    saveSummary(date, { diary: diary === "" ? null : diary });
    notify("保存しました");
  };

  const mealField = (key: MealKey, nested = false) => (
    <div key={key} className={nested ? "ml-4 border-l-2 border-line pl-3" : ""}>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-sm text-ink">{nested ? `└ ${MEAL_LABEL[key]}（夕食に含める）` : MEAL_LABEL[key]}</label>
      </div>
      <LimitedField
        ariaLabel={MEAL_LABEL[key]}
        value={meals[key]}
        onChange={(v) => setMeals((m) => ({ ...m, [key]: v }))}
        onBlur={() => commitMeal(key)}
        totalCount={mealTotal}
        limit={MEAL_LIMIT}
        overCount={overFor(key)}
        placeholder={key === "alcohol" ? "例: ビール500" : undefined}
        disabled={readOnly}
      />
    </div>
  );

  return (
    <section aria-label="食事・日記" className="space-y-4 px-4 py-4">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold">食事</h2>
          <CountLabel count={mealTotal} limit={MEAL_LIMIT} />
        </div>
        <div className="space-y-2.5">
          {mealField("breakfast")}
          {mealField("lunch")}
          {expanded && mealField("snack")}
          {mealField("dinner")}
          {expanded && mealField("alcohol", true)}
        </div>
        {!expanded && !readOnly && (
          <button type="button" onClick={() => setExpanded(true)} className="mt-2 min-h-11 text-sm font-bold text-brand-700">
            ＋ 間食・飲酒を記録する
          </button>
        )}
        {mealOver > 0 && (
          <p role="status" className="mt-2 rounded-lg bg-warm-50 px-3 py-2 text-xs leading-relaxed text-ink">
            少しお腹いっぱい（70文字制限）になってしまいました。文字を少し削ってもらえると、先生に渡す紙に綺麗に収まります。
            <span className="ml-1 font-bold text-danger">（まだ保存されていません）</span>
          </p>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-sm font-bold">日記</h2>
          <CountLabel count={diaryCount} limit={DIARY_LIMIT} />
        </div>
        <LimitedField
          ariaLabel="日記"
          multiline
          minRows={3}
          value={diary}
          onChange={setDiary}
          onBlur={commitDiary}
          totalCount={diaryCount}
          limit={DIARY_LIMIT}
          overCount={diaryOver}
          placeholder="1日の出来事をまとめましょう"
          disabled={readOnly}
        />
        {diaryOver > 0 && (
          <p role="status" className="mt-2 rounded-lg bg-warm-50 px-3 py-2 text-xs leading-relaxed text-ink">
            少し書きすぎてしまいました（90文字制限）。文字を少し削ってもらえると、先生に渡す紙に綺麗に収まります。
            <span className="ml-1 font-bold text-danger">（まだ保存されていません）</span>
          </p>
        )}
      </div>
    </section>
  );
}
