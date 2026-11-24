"use client";

/**
 * 【新規作成】frontend/src/components/MainScreen.tsx
 * メイン画面（/）。画面幅が md（768px）以上なら W-03（PC）、未満なら W-06（スマホ）を表示する。
 * 未ログインなら W-01 へ遷移する。
 * 開いた直後は、いつも今日を表示する（W-05 から戻ったときも、今日を含む週なら今日。Ver.1.1.0）。?date=YYYY-MM-DD で表示する日を指定できるのは、W-05 の「戻る」で来たときだけ
 * （W-05 が sessionStorage に印を付ける。今日を含む週より先は今日に補正）。ホーム画面に置いた古い URL の日付で、
 * 前の週が開かないようにするため（Ver.1.0.31）。
 * 選んだ日は、日本時間で日付が変わったら捨てて、今日に戻す（開いたままの画面が前の日の週に残らない）。
 * どちらの画面も同じ日付の状態（date）を共有するので、画面幅を変えても同じ日・週のまま切り替わる。
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { useRequireAuth } from "@/components/common/useAuthGuard";
import { Checking } from "@/components/auth/AuthParts";
import { MobileApp } from "@/components/mobile/MobileApp";
import { DesktopApp } from "@/components/pc/DesktopApp";
import { WeekGate } from "@/components/common/WeekGate";
import { addDays, weekStartOf } from "@/lib/date";
import { cameFromPreview, clearFromPreview } from "@/lib/fromPreview";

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
  // 選んだ日と、選んだ日の「今日」（日付が変わったら無効にする）
  const [pickedState, setDateState] = useState<{ date: string; on: string } | null>(null);
  const picked = pickedState && pickedState.on === today ? pickedState.date : null;
  const [fromPreview] = useState(cameFromPreview);
  useEffect(() => clearFromPreview(), []);

  // 初期の日付: W-05 から戻ったときだけ ?date=（今日を含む週より先は今日に補正）、それ以外は今日
  const q = fromPreview ? params.get("date") : null;
  // 戻った先の週が今日を含む週なら、週の開始日ではなく今日を出す（Q-121）
  const initial = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= max ? (q >= weekStartOf(today, wsd) ? today : q) : today;
  const date: string | null = allowed ? (picked ?? initial) : null;

  if (!allowed || isDesktop === null || date === null) return <Checking />;
  const setDate = (d: string) => setDateState({ date: d > max ? today : d, on: today });
  return (
    <WeekGate date={date}>
      {isDesktop ? <DesktopApp date={date} setDate={setDate} /> : <MobileApp date={date} setDate={setDate} />}
    </WeekGate>
  );
}
