/**
 * 【新規作成】frontend/playwright.config.ts
 * E2E テスト（Playwright）の設定。ブラウザは、手元の Google Chrome を使う（ブラウザ本体のダウンロードは不要）。
 * 前提: Laravel（docker compose up -d。http://localhost:8000）が動いていること。
 * Next.js は、起動していなければ npm run dev で起動する（すでに起動していればそれを使う）。
 * 実行: npm run test:e2e。テストごとに新しい利用者を登録するので、既存のデータには触れない（メールは @example.test）。
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
