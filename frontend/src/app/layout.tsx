/**
 * 【変更】frontend/src/app/layout.tsx
 * アプリ全体のレイアウト。日本語（lang="ja"）、スマホの拡大を禁止しない viewport、
 * モック用の状態（AppStoreProvider）とスナックバー・開発ツールを全画面に提供する。
 */
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppStoreProvider } from "@/store/AppStore";
import { DevTools } from "@/components/common/DevTools";
import { NavTracker } from "@/components/common/NavTracker";

export const metadata: Metadata = {
  title: "RePace",
  description: "リワーク（復職支援）の生活記録表をデジタル化する週間行動＆気分記録アプリ",
};

/** ピンチ拡大を禁止しない（設計書 F-07 の 2.2）。 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AppStoreProvider>
          <NavTracker />
          {children}
          <DevTools />
        </AppStoreProvider>
      </body>
    </html>
  );
}
