# RePace フロントエンド（Next.js 16 + Tailwind CSS v4）

画面（W-01〜W-06）を担当する。データは Laravel の JSON API（`/api/v1`）から取得する（モックは Ver.1.0.10 で廃止した）。
全体の説明・環境構築は、リポジトリ直下の [README](../README.md) を参照。

## 起動

Laravel（API）を先に起動しておく（リポジトリ直下で `docker compose up -d`、`docker compose exec php php artisan migrate:fresh --seed`）。

```bash
cd frontend
cp .env.example .env.local   # 初回だけ（API_BASE_URL・NEXT_PUBLIC_APP_VERSION）
npm install
npm run dev                  # http://localhost:3000
```

- `/api/*`・`/sanctum/*` は、Next.js の rewrites で Laravel（`API_BASE_URL`）へ中継する（同一オリジンなので Sanctum の Cookie 認証が使える）。
- シーダーのテストユーザー: `taro@example.com` / `password123`（開発用。本番では作られない）。
- 開発サーバー（`npm run dev`）は、iOS シミュレータの Safari で「確認中…」のまま進まないことがある。iPhone・iOS・Android の端末で確認するときは、`npm run build && npm start`（本番と同じビルド）を使う。Android の Chrome は開発サーバーでも画面は動くが、印刷の確認は本番ビルドで行う。
- バージョン表示は環境変数 `NEXT_PUBLIC_APP_VERSION`（未設定なら出ない）。ビルド時に埋め込まれるので、変えたら再起動（本番は再デプロイ）する。

## 画面

| 画面 | URL | 補足 |
| --- | --- | --- |
| W-01 ログイン | `/login` | 失敗が続くと一時ロック（F-02） |
| W-02 ユーザー登録 | `/register` | 登録後、そのままログインする |
| W-03 / W-06 メイン | `/`（`?date=YYYY-MM-DD`） | 画面幅 768px 以上で W-03（PC）、未満で W-06（スマホ） |
| W-04 設定 | `/settings` | 週の開始曜日（F-09） |
| W-05 PDF プレビュー | `/preview`（`?date=`） | 未アクティベーションは「SAMPLE」の透かし。招待コードで解除し、印刷（PDF 保存）できる |
| 404 / 403 / 500 | 存在しない URL／`/forbidden`／描画エラー | 共通エラー画面。ログイン状態を保ったまま戻れる |

## 確認コマンド

```bash
npm run lint        # ESLint
npx tsc --noEmit    # 型チェック
npm run build       # 本番ビルド
```

フロントエンドの単体テスト・E2E テストのフレームワークは導入していない（[設計書 7.2](../docs/設計書.md)）。画面は、ブラウザ・実機（iPhone）で確かめる。

## 端末ごとのアクセス

- PC: `http://localhost:3000`
- iOS シミュレータ: `http://localhost:3000`（ホストの localhost に届く）
- Android エミュレータ: `http://10.0.2.2:3000`（`next.config.ts` の `allowedDevOrigins` と、Laravel の `SANCTUM_STATEFUL_DOMAINS` に追加が要る。詳細はルートの README）

## ディレクトリ

```
src/app/           ページ（App Router）と共通エラー画面
src/components/    画面の部品（pc/ mobile/ sheet/ preview/ settings/ memo/ auth/ common/）
src/lib/           API クライアント（api.ts）、日付・時刻・区間の配置などの純粋関数
src/store/         アプリ全体の状態（AppStore。週データ・ユーザー・保存の状態）
src/types/         API のレスポンスの型（設計書 5 章と同じ形）
```
