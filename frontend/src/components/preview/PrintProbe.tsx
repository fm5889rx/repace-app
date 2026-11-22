"use client";

/**
 * 【新規作成】frontend/src/components/preview/PrintProbe.tsx
 * 印刷の診断用（W-05 の URL に ?printdebug=1 を付けたときだけ表示。通常は何も出さない）。
 * 実機（とくに Android の Chrome）の印刷で、ページの大きさがどう扱われるかを、印刷プレビューの見た目で確かめる。
 * 印刷のときだけ、各ページの左上に、次の 3 つの枠と、版（Ver）を出す。
 *   赤: 幅 100vw × 高さ 100vh ／ 青: 幅 100vw × 高さ 70.7vw（A4 横の比率）／ 緑: 幅 100vw × 高さ 141.4vw（A4 縦の比率）
 * 枠が紙のどこまで届くか、何ページに分かれるかで、印刷のときの vw・vh と、ページの高さが分かる。
 */
export function PrintProbe() {
  const box = "fixed left-0 top-0 box-border border-4 text-[10px] font-bold leading-tight";
  return (
    <div className="hidden print:block" aria-hidden="true">
      <div className={`${box} border-green-600 text-green-700`} style={{ width: "100vw", height: "141.4vw" }}>
        <span className="block pt-24">緑: 100vw × 141.4vw（A4縦）</span>
      </div>
      <div className={`${box} border-blue-600 text-blue-700`} style={{ width: "100vw", height: "70.7vw" }}>
        <span className="block pt-12">青: 100vw × 70.7vw（A4横）</span>
      </div>
      <div className={`${box} border-red-600 text-red-700`} style={{ width: "100vw", height: "100vh" }}>
        <span className="block">赤: 100vw × 100vh　Ver.{process.env.NEXT_PUBLIC_APP_VERSION ?? "?"}</span>
      </div>
    </div>
  );
}
