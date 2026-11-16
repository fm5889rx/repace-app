/**
 * 【新規作成】frontend/src/components/common/ManualLink.tsx
 * 「使い方ガイド」（かんたん操作ガイド。静的ファイル /manual/index.html）を別タブで開くリンク。
 * ログイン前（W-01・W-02）にも、ログイン後（W-03・W-06）にも置く。マニュアルは Next.js のページではなく
 * public/manual/ の静的ファイルのため、next/link ではなく通常の <a> で開く。
 * 元になるファイルは docs/manual/（更新したら public/manual/ へ同期する。docs/manual/README.md）。
 */
export const MANUAL_URL = "/manual/index.html";

interface Props {
  className?: string;
  role?: "menuitem";
  onClick?: () => void;
  children: React.ReactNode;
}

export function ManualLink({ className, role, onClick, children }: Props) {
  return (
    <a href={MANUAL_URL} target="_blank" rel="noopener noreferrer" role={role} onClick={onClick} className={className}>
      {children}
      <span className="sr-only">（新しいタブで開きます）</span>
    </a>
  );
}
