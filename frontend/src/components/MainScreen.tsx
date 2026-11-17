"use client";

/**
 * 【新規作成】frontend/src/components/MainScreen.tsx
 * メイン画面（/）。画面幅が md（768px）以上なら W-03（PC）、未満なら W-06（スマホ）を表示する。
 * 未ログインなら W-01 へ遷移する。表示する日は ?date=YYYY-MM-DD で指定できる（今日を含む週より先は今日に補正）。
 * どちらの画面も同じ日付の状態（date）を共有するので、画面幅を変えても同じ日・週のまま切り替わる。
 */
import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { useRequireAuth } from "@/components/common/useAuthGuard";
import { Checking } from "@/components/auth/AuthParts";
import { MobileApp } from "@/components/mobile/MobileApp";
import { DesktopApp } from "@/components/pc/DesktopApp";
import { WeekGate } from "@/components/common/WeekGate";
import { addDays, weekStartOf } from "@/lib/date";

/** 画面幅が md 以上か（サーバー側では判定できないので、判定できるまで null）。 */
function useIsDesktop(): boolean | null {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 768px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => null,
  );
}

export function MainScreen() {
  const { allowed } = useRequireAuth();
  const { today, user } = useAppStore();
  const params = useSearchParams();
  const isDesktop = useIsDesktop();
  const wsd = user?.week_start_day ?? 1;
  const max = addDays(weekStartOf(today, wsd), 6);
  const [picked, setDateState] = useState<string | null>(null);

  // 初期の日付: ?date= があればそれ（今日を含む週より先は今日に補正）、なければ今日
  const q = params.get("date");
  const initial = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= max ? q : today;
  const date: string | null = allowed ? (picked ?? initial) : null;

  if (!allowed || isDesktop === null || date === null) return <Checking />;
  const setDate = (d: string) => setDateState(d > max ? today : d);
  return (
    <WeekGate date={date}>
      {isDesktop ? <DesktopApp date={date} setDate={setDate} /> : <MobileApp date={date} setDate={setDate} />}
    </WeekGate>
  );
}
