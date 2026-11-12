/**
 * 【新規作成】frontend/src/lib/unit.ts
 * 生活記録表シートの寸法の単位。画面では 1mm のままだが、印刷では CSS 変数 --u を
 * 「印刷できる範囲に収まる大きさ」（min(幅/297, 高さ/210)）にして、シート全体を縮める。
 * これにより、印刷ダイアログの余白・用紙の設定で印刷できる範囲が狭くなっても、右や下が切れずに1ページに収まる。
 * 1pt は 0.352778mm。
 */
export const mm = (n: number): string => `calc(${n} * var(--u, 1mm))`;
export const pt = (n: number): string => mm(n * 0.352778);
