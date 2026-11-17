"use client";

/**
 * 【新規作成】frontend/src/components/common/WeekGate.tsx
 * 週のデータ（R-01）を取り終えてから、中の画面（W-03・W-06・W-05）を出す門。
 * - まだ取得していない週: 読み込み中の表示（1秒超で「接続中…」、3秒超で経過秒数つきの「サーバーを起動しています…」。
 *   最大60秒待つ。Render のコールドスタート対策）。
 * - 失敗: 共通のエラー画面（403・404・それ以外は 500 の「もう一度試す」）。ログイン状態は維持する（Q-97）。
 * - refresh: 取得済みでも、表示は続けたまま裏で取り直す（W-05 のように、印刷前に最新を使いたい画面用）。
 * 画面の途中で hooks を使い終えてから門を置きたいとき（W-05）は、useWeekLoad を直接使う。
 */
import { useEffect, useState } from "react";
import { useAppStore } from "@/store/AppStore";
import { ApiError } from "@/lib/api";
import { Checking } from "@/components/auth/AuthParts";
import { ErrorScreen, type ErrorStatus } from "@/components/common/ErrorScreen";

export interface WeekLoad {
  state: "loading" | "error" | "ready";
  status: ErrorStatus;
  retry: () => void;
}

/** 日付を含む週を取得する（取得済みなら、すぐ ready。refresh なら裏で取り直す）。 */
export function useWeekLoad(date: string, refresh = false): WeekLoad {
  const { hasWeek, loadWeek } = useAppStore();
  // 失敗した日付と状態コード（日付が変われば、失敗は引き継がない）
  const [failed, setFailed] = useState<{ date: string; status: ErrorStatus } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cached = hasWeek(date);

  useEffect(() => {
    // 取得済みで、取り直しも要らないなら何もしない
    if (cached && !refresh && attempt === 0) return;
    let alive = true;
    loadWeek(date)
      .then(() => {
        if (alive) setFailed(null);
      })
      .catch((e) => {
        if (!alive || (e instanceof ApiError && e.status === 401)) return;
        const status: ErrorStatus = e instanceof ApiError && (e.status === 403 || e.status === 404) ? e.status : 500;
        setFailed({ date, status });
      });
    return () => {
      alive = false;
    };
    // cached は取得の結果として変わるため、依存に入れない（入れると、取得のたびに取り直しが走る）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, refresh, attempt, loadWeek]);

  const retry = () => {
    setFailed(null);
    setAttempt((n) => n + 1);
  };
  // 取り直しの失敗は、取得済みの表示を消さない
  if (failed && failed.date === date && !cached) return { state: "error", status: failed.status, retry };
  return { state: cached ? "ready" : "loading", status: 500, retry };
}

/** 読み込み中・失敗の画面（ready のときは null）。 */
export function weekLoadScreen(load: WeekLoad): React.ReactNode {
  if (load.state === "error") return <ErrorScreen status={load.status} onRetry={load.status === 500 ? load.retry : undefined} />;
  if (load.state === "loading") return <Checking label="読み込み中…" />;
  return null;
}

interface Props {
  /** 見たい週に含まれる日付 */
  date: string;
  refresh?: boolean;
  children: React.ReactNode;
}

export function WeekGate({ date, refresh = false, children }: Props) {
  const load = useWeekLoad(date, refresh);
  return load.state === "ready" ? <>{children}</> : <>{weekLoadScreen(load)}</>;
}
