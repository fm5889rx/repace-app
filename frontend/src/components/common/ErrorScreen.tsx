"use client";

/**
 * 【新規作成】frontend/src/components/common/ErrorScreen.tsx
 * 共通のエラー画面（404 見つかりません／403 開けません／500 うまく表示できません）。
 * ブラウザ標準の冷たいエラー画面ではなく、落ち着いたティール基調のやさしい画面を出す。
 * - セッション維持: 403・404 でログイン状態（ストアの user）を破棄しない。ログアウトの処理は一切呼ばない。
 * - 戻り方の2つの導線:
 *   「1つ前の画面に戻る」: アプリの中に戻り先があれば router.back()。URL を直接開いたなど履歴がなければ、
 *     安全にメイン画面（未ログインなら W-01）へフォールバックする。
 *   「今週の記録（メイン画面）へ戻る」: ログイン中なら、再ログインを求めずにメイン画面（W-03／W-06）へ。
 *     未ログインのときだけ、ログイン画面（W-01）へ案内する。
 */
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { canGoBackInApp } from "@/lib/navHistory";

export type ErrorStatus = 403 | 404 | 500;

const COPY: Record<ErrorStatus, { icon: string; title: string; body: string }> = {
  404: {
    icon: "🌿",
    title: "ページが見つかりませんでした",
    body: "URL が違うか、ページが移動した可能性があります。あわてなくて大丈夫です。",
  },
  403: {
    icon: "🍃",
    title: "このページは開けません",
    body: "このページを見る権限がないようです。ほかの方の記録や、権限のないページは表示できません。",
  },
  500: {
    icon: "☁️",
    title: "うまく表示できませんでした",
    body: "一時的な問題かもしれません。少し待ってから、もう一度お試しください。",
  },
};

interface Props {
  status: ErrorStatus;
  /** 500 のときの「もう一度試す」 */
  onRetry?: () => void;
}

export function ErrorScreen({ status, onRetry }: Props) {
  const router = useRouter();
  const { ready, user } = useAppStore();
  const c = COPY[status];
  const loggedIn = ready && user !== null;

  /** 1つ前の画面へ。戻り先がなければメイン画面（未ログインなら W-01）へ。 */
  const goBack = () => {
    if (canGoBackInApp()) router.back();
    else router.replace(loggedIn ? "/" : "/login");
  };
  /** 今週の記録（メイン画面）へ。ログイン中は再ログインを求めない。 */
  const goMain = () => router.push(loggedIn ? "/" : "/login");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-paper px-4 py-8">
      <div className="w-full max-w-[440px] rounded-2xl border border-line-soft bg-surface px-6 py-8 text-center shadow-sm">
        <div className="mb-1 text-sm font-bold tracking-wide text-brand-700">RePace</div>
        <div className="my-3 text-5xl" aria-hidden="true">{c.icon}</div>
        <p className="text-xs font-bold tracking-widest text-muted">エラー {status}</p>
        <h1 className="mt-1 text-lg font-bold text-ink">{c.title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">{c.body}</p>
        {loggedIn && (
          <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-xs leading-relaxed text-brand-700">
            ログインはそのままです。記録は消えていません。
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {onRetry && (
            <button type="button" onClick={onRetry} className="min-h-12 rounded-xl border border-brand-600 bg-surface px-4 text-sm font-bold text-brand-700 hover:bg-brand-50">
              もう一度試す
            </button>
          )}
          <button type="button" onClick={goBack} className="min-h-12 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:bg-brand-50">
            ‹ 1つ前の画面に戻る
          </button>
          <button type="button" onClick={goMain} className="min-h-12 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-brand-700">
            {loggedIn ? "今週の記録（メイン画面）へ戻る" : "ログイン画面へ"}
          </button>
        </div>
      </div>
    </main>
  );
}
