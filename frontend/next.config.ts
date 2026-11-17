import type { NextConfig } from "next";

/**
 * Next.js の設定。
 *
 * ブラウザ・iOS シミュレータ・Android エミュレータは、常に Next.js の URL だけと通信する。
 * `/api/*` と `/sanctum/*` は rewrites で Laravel へ中継するため、どの端末から見ても
 * 「同一オリジン」になり、Sanctum の Cookie（第三者 Cookie 制限の対象外）が使える。
 *
 * - API_BASE_URL: 中継先（Laravel の URL）。サーバー側だけで使い、ブラウザには出さない。
 *   Next.js をホストで動かす開発では `http://localhost:8000`（Docker の nginx の公開ポート）。
 *   Next.js を Docker 内で動かすときは `http://nginx`（Compose のサービス名）にする。
 */
const apiBaseUrl = (process.env.API_BASE_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  /**
   * 開発サーバーに、localhost 以外のホスト名でアクセスする端末を許可する（本番には影響しない）。
   * - 10.0.2.2: Android エミュレータからホストを指す特殊な IP
   * - 192.168.*.*: 同じ LAN のローカル IP（iOS シミュレータ・実機の確認用）
   * ポートは含めない（ホスト名だけが照合される）。
   */
  allowedDevOrigins: ["10.0.2.2", "192.168.*.*"],
  experimental: {
    /**
     * rewrites の中継（Next.js が自分で行う場合）が、API の応答を待つ最長の時間（ミリ秒）。
     * 既定は30秒で、Render の無料枠のコールドスタート（最大約60秒）の途中で切れてしまうため、90秒にする。
     * Vercel に置いたときは、Vercel の CDN が外部への中継を行い、その待ち時間の上限は120秒（Vercel の仕様）。
     * 画面側（lib/api.ts）は60秒で待ちをやめるので、どちらもそれより長くしてある。
     */
    proxyTimeout: 90_000,
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiBaseUrl}/api/:path*` },
      { source: "/sanctum/:path*", destination: `${apiBaseUrl}/sanctum/:path*` },
    ];
  },
};

export default nextConfig;
