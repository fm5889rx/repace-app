"use client";

/**
 * 【新規作成】frontend/src/components/mobile/MoodSection.tsx
 * W-06 の気分・疲労感の領域（日付見出しの直下。F-05 の 2.1）。
 * - 朝の気分（◯）: 5刻みのドラムロール（先頭に「未入力」）。止まって約0.6秒後に自動保存する。
 * - 1日の気分（％）: 顔絵文字5つ（1タップで入力）とドラムロール（5%刻みの微調整）。
 * - 疲労感（△）: 元気の残量のバッテリー型スライダー（保存は疲労感の強さ＝100−残量に変換）。
 * 保存はストアの saveSummary（R-03）で、保存したら画面下のスナックバーに「保存しました」を出す。
 */
import { useMemo } from "react";
import { useAppStore } from "@/store/AppStore";
import type { DaySummary } from "@/types/api";
import { DrumRoll, type DrumItem } from "@/components/common/DrumRoll";
import { BatterySlider } from "./BatterySlider";
import { FACES, MOOD_VALUES, dayMoodLabel, fatigueToRemain, remainToFatigue } from "@/lib/mood";

interface Props {
  date: string;
  summary: DaySummary | null;
  readOnly: boolean;
}

export function MoodSection({ date, summary, readOnly }: Props) {
  const { saveSummary, notifySaved } = useAppStore();
  const morningItems = useMemo<DrumItem<number | null>[]>(
    () => [{ value: null, label: "未入力" }, ...MOOD_VALUES.map((v) => ({ value: v, label: `${v}` }))],
    [],
  );
  const dayItems = useMemo<DrumItem<number | null>[]>(
    () => [{ value: null, label: "未入力" }, ...MOOD_VALUES.map((v) => ({ value: v, label: dayMoodLabel(v) }))],
    [],
  );
  const save = (patch: Partial<DaySummary>) => {
    if (saveSummary(date, patch)) notifySaved();
  };
  const morning = summary?.morning_mood ?? null;
  const dayMood = summary?.day_mood ?? null;
  const fatigue = summary?.fatigue ?? null;

  return (
    <section aria-label="気分・疲労感" className="space-y-5 px-4 pb-2 pt-3">
      <div>
        <h2 className="mb-1 text-sm font-bold">朝の気分（◯）</h2>
        <DrumRoll ariaLabel="朝の気分" items={morningItems} value={morning} disabled={readOnly} onCommit={(v) => save({ morning_mood: v })} />
      </div>

      <div>
        <h2 className="mb-1 text-sm font-bold">1日の気分（％）</h2>
        <div className="mb-2 grid grid-cols-5 gap-1.5" data-no-swipe>
          {FACES.map((f) => {
            const on = dayMood === f.value;
            return (
              <button
                key={f.value}
                type="button"
                disabled={readOnly}
                aria-label={`${f.word}（${f.value}%）`}
                aria-pressed={on}
                onClick={() => save({ day_mood: on ? null : f.value })}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-0.5 text-[11px] leading-tight transition-colors ${
                  on ? "border-brand-600 bg-brand-100 font-bold text-brand-700" : "border-line bg-surface text-muted active:bg-brand-50"
                } disabled:opacity-60`}
              >
                <span className="text-2xl" aria-hidden="true">{f.emoji}</span>
                {f.word}
              </button>
            );
          })}
        </div>
        <DrumRoll ariaLabel="1日の気分（％）" items={dayItems} value={dayMood} disabled={readOnly} onCommit={(v) => save({ day_mood: v })} />
      </div>

      <BatterySlider
        remain={fatigue === null ? null : fatigueToRemain(fatigue)}
        disabled={readOnly}
        onCommit={(r) => save({ fatigue: r === null ? null : remainToFatigue(r) })}
      />
    </section>
  );
}
