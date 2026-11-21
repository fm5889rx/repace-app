/**
 * 【新規作成】frontend/src/lib/fromPreview.ts
 * W-05（PDFプレビュー）の「戻る」で記録画面へ戻るときの印（sessionStorage）。
 * 記録画面は、開いた直後はいつも今日を出す。URL の ?date= を使うのは、この印があるときだけ。
 * ホーム画面やブックマークに残った古い URL の日付で、前の週が開かないようにするため（Ver.1.0.31）。
 */
const KEY = "repace:from-preview";

/** 「戻る」を押したときに、印を付ける。 */
export function markFromPreview(): void {
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    /* 使えない環境では、今日が開く */
  }
}

/** 印があるか（読むだけ）。 */
export function cameFromPreview(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** 印を消す。 */
export function clearFromPreview(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* 何もしない */
  }
}
