"use client";

/**
 * 【新規作成】frontend/src/components/mobile/WeekNotes.tsx
 * W-06 の最下部: 今週の目標（40文字）・今週の所感（250文字）と、週の確定ボタン（F-10・F-11）。
 * その週に共通の内容で、どの日の画面でも同じ内容を表示する。残り文字数だけを表示する（枠の色は変えない）。
 * 保存は入力の確定（フォーカスが外れたとき）。上限を超えている間は保存しない。
 * 確定ボタンは、週の最終日以降で、所感が入力されているときだけ押せる。押すと確認ダイアログを出し、
 * 確定後はその週のすべてが読み取り専用になる（取り消しはできない）。
 * 週が変わったときは、親が key（週の開始日）を変えて作り直す。
 */
import { useState } from "react";
import type { WeekData } from "@/types/api";
import { useAppStore } from "@/store/AppStore";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EncouragementDialog } from "@/components/common/EncouragementDialog";
import { useCheer } from "@/components/common/useCheer";
import { LockedOverlay } from "@/components/common/LockedOverlay";
import { GOAL_LIMIT, REFLECTION_LIMIT, REFLECTION_PLACEHOLDER, countChars } from "@/lib/chars";
import { md } from "@/lib/date";
import { confirmOnEnter } from "@/lib/enterConfirm";

interface Props {
  week: WeekData;
  today: string;
}

export function WeekNotes({ week, today }: Props) {
  const { saveNotes, confirmWeek, unconfirmWeek, notify } = useAppStore();
  const [goal, setGoal] = useState(week.weekly_goal ?? "");
  const [reflection, setReflection] = useState(week.weekly_reflection ?? "");
  const [asking, setAsking] = useState(false);
  const [unAsking, setUnAsking] = useState(false);
  const cheer = useCheer();

  const locked = week.is_confirmed;
  const atEnd = today >= week.end_date;
  const hasReflection = reflection.trim() !== "";
  const canConfirm = !locked && atEnd && hasReflection && countChars(reflection) <= REFLECTION_LIMIT;
  const why = locked ? null : !atEnd ? `${md(week.end_date)}（最終日）から完成できます` : !hasReflection ? "所感を入力すると押せます" : null;

  const count = (v: string, limit: number) => {
    const left = limit - countChars(v);
    return left >= 0 ? <span className="text-xs text-muted">残り {left} 文字</span> : <span className="text-xs font-bold text-danger">超過 {-left} 文字</span>;
  };
  const commit = (patch: { weekly_goal?: string | null; weekly_reflection?: string | null }, v: string, limit: number) => {
    if (countChars(v) > limit) return;
    if (saveNotes(week.start_date, patch)) notify("保存しました");
  };

  return (
    <section aria-label="今週の目標・所感" className="space-y-3 border-t border-line-soft bg-surface px-4 py-4">
      <LockedOverlay locked={locked} className="space-y-3">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="m-goal" className="text-sm font-bold">今週の目標（40字）</label>
          {count(goal, GOAL_LIMIT)}
        </div>
        <input
          id="m-goal"
          value={goal}
          disabled={locked}
          onChange={(e) => setGoal(e.target.value)}
          onKeyDown={confirmOnEnter}
          onBlur={() => commit({ weekly_goal: goal === "" ? null : goal }, goal, GOAL_LIMIT)}
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-base disabled:bg-gray-100"
        />
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="m-ref" className="text-sm font-bold">今週の所感（250字）</label>
          {count(reflection, REFLECTION_LIMIT)}
        </div>
        <textarea
          id="m-ref"
          rows={4}
          value={reflection}
          disabled={locked}
          placeholder={REFLECTION_PLACEHOLDER}
          onChange={(e) => setReflection(e.target.value)}
          onBlur={() => commit({ weekly_reflection: reflection === "" ? null : reflection }, reflection, REFLECTION_LIMIT)}
          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-base leading-6 disabled:bg-gray-100"
        />
      </div>
      </LockedOverlay>

      {locked ? (
        <div>
          <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700">
            確定済み（{week.confirmed_at?.slice(0, 10).replaceAll("-", "/")}）。閲覧と印刷のみできます。
          </p>
          <button
            type="button"
            onClick={() => setUnAsking(true)}
            className="mt-2 min-h-11 w-full rounded-xl border border-brand-600 px-4 text-sm font-bold text-brand-700 hover:bg-brand-50"
          >
            確定を解除して編集する
          </button>
        </div>
      ) : (
        <div>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => setAsking(true)}
            className="min-h-12 w-full rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:bg-gray-300 disabled:text-gray-500"
          >
            所感を保存してこの週を完成させる
          </button>
          {why && <p className="mt-1.5 text-center text-xs text-muted">{why}</p>}
        </div>
      )}

      <ConfirmDialog
        open={asking}
        title="この週を完成させます"
        message={
          <>
            <p>完成すると、この週の記録は変更できなくなります（表示と印刷はできます）。よろしいですか？</p>
            <p className="mt-2">最終日の夜までの行動（〜24:00）は入力しましたか？ 完成後は追加できません。</p>
          </>
        }
        confirmLabel="完成させる"
        onConfirm={() => {
          setAsking(false);
          // 所感も一緒に送って確定（R-07）し、続けて労いメッセージ（R-09）を取る
          cheer.run((onConfirmed) => confirmWeek(week.start_date, { weekly_goal: goal === "" ? null : goal, weekly_reflection: reflection }, onConfirmed));
        }}
        onCancel={() => setAsking(false)}
      />
      <ConfirmDialog
        open={unAsking}
        title="確定を解除しますか？"
        message={<p>この週の確定を解除して、再び編集できるようにしますか？（入力済みの所感はそのまま残ります）</p>}
        confirmLabel="解除する"
        onConfirm={() => {
          setUnAsking(false);
          void unconfirmWeek(week.start_date);
        }}
        onCancel={() => setUnAsking(false)}
      />
      <EncouragementDialog message={cheer.message} waiting={cheer.waiting} onClose={cheer.close} />
    </section>
  );
}
