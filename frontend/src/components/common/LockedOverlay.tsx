"use client";

/**
 * 【新規作成】frontend/src/components/common/LockedOverlay.tsx
 * 確定済みの週の編集領域に重ねる、透明な覆い（読み取り専用）。
 * 入力しようとしてタップ・クリックすると、画面全体を切り替えずに、スナックバーで
 * 「この週は確定済みのため編集できません」と知らせる（エラー画面にはしない。ログイン状態もそのまま）。
 * 横スワイプ・縦スクロールは邪魔しない。locked でなければ、子をそのまま表示する（位置の基準になる relative の枠だけ残す）。
 */
import { useAppStore, LOCKED_WEEK_MESSAGE } from "@/store/AppStore";

export function LockedOverlay({ locked, children, className = "" }: { locked: boolean; children: React.ReactNode; className?: string }) {
  const { notifyLocked } = useAppStore();
  return (
    <div className={`relative ${className}`}>
      {children}
      {locked && (
      <button
        type="button"
        aria-label={LOCKED_WEEK_MESSAGE}
        onClick={notifyLocked}
        className="absolute inset-0 z-20 cursor-not-allowed bg-transparent"
      />
      )}
    </div>
  );
}
