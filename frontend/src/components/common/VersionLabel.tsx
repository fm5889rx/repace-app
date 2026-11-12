/**
 * 【新規作成】frontend/src/components/common/VersionLabel.tsx
 * 現在のバージョン（例: Ver.1.0.0）を、小さく薄いグレーで表示する部品。
 * 値は環境変数 NEXT_PUBLIC_APP_VERSION の1か所だけから出す。未設定のときは何も表示しない。
 * 薄い色（コントラストが低い）ことを許容する代わりに、読み上げでは「バージョン 1.0.0」と読めるようにする。
 * W-05 の A4 シートの中には置かない（画面の外の帯にだけ置く。設計書 3.6）。
 */
export function VersionLabel({ className = "" }: { className?: string }) {
  const v = process.env.NEXT_PUBLIC_APP_VERSION;
  if (!v) return null;
  return (
    <span className={`rp-no-print whitespace-nowrap text-xs text-gray-400 ${className}`}>
      <span aria-hidden="true">Ver.{v}</span>
      <span className="sr-only">バージョン {v}</span>
    </span>
  );
}
