/**
 * 【新規作成】frontend/src/lib/navHistory.ts
 * 「1つ前の画面に戻る」を安全に出すための、ブラウザ履歴の判定（共通エラー画面で使う）。
 * 画面を開いた時点の履歴の長さを覚えておき、その後にアプリの中で移動していれば、戻れると判断する。
 * URL を直接開いたなど、アプリの中に戻り先がない場合は、戻れない（メイン画面へフォールバックする）。
 * 前のページが別のサイトだった場合も、戻らない（アプリの外へ出さない）。
 */
let initialLength: number | null = null;

/** 全画面の読み込み直後に1回だけ呼ぶ（履歴の長さを覚える）。 */
export function initNavHistory(): void {
  if (initialLength === null && typeof window !== "undefined") initialLength = window.history.length;
}

/** アプリの中に、1つ前の画面があるか。 */
export function canGoBackInApp(): boolean {
  if (typeof window === "undefined" || initialLength === null) return false;
  // 読み込み後に、アプリの中で移動している
  if (window.history.length > initialLength) return true;
  // リロードなどで履歴が増えていなくても、前のページが同じアプリなら戻れる
  try {
    const ref = document.referrer;
    return window.history.length > 1 && ref !== "" && new URL(ref).origin === window.location.origin;
  } catch {
    return false;
  }
}
