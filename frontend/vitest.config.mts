/**
 * 【新規作成】frontend/vitest.config.mts
 * フロントエンドの自動テスト（Vitest）の設定。対象は、画面から独立した処理（src/lib）。
 * 実行: npm test / カバレッジ: npm run test:coverage
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    },
  },
});
