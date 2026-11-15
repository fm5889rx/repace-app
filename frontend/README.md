# RePace フロントエンド（Next.js 16 + Tailwind CSS v4）

## 先行UI（モック駆動）の確認方法

バックエンド（Laravel / DB）には**つながず**、画面と操作感だけを確かめられる状態になっている。
データはブラウザのメモリ上のモック（`src/mocks/rePaceMockData.ts`）で、型は設計書の API（R-01・A-04）と同じ形（`src/types/api.ts`）。

```bash
cd frontend
cp .env.example .env.local   # 初回だけ（NEXT_PUBLIC_APP_VERSION・NEXT_PUBLIC_MOCK_TOOLS を含む）
npm run dev
```

| 画面 | URL | 補足 |
| --- | --- | --- |
| W-01 ログイン | `/login` | 何を入れても成功。`fail@example.com` は認証失敗、`locked@example.com` は24時間ロックの表示 |
| W-02 ユーザー登録 | `/register` | `dup@example.com` は「すでに登録されています」の表示。招待コード欄はない |
| W-03 / W-06 メイン | `/`（`?date=YYYY-MM-DD`） | 画面幅 768px 以上で W-03（PC）、未満で W-06（スマホ） |
| W-05 PDFプレビュー | `/preview`（`?date=`） | 全員がプレビューを見られる。未アクティベーションは「SAMPLE」の透かし付きで、「🔒 印刷」を押すとアクティベーション・モーダル。招待コード `REPACE2026` で透かしが消える |
| W-04 設定 | `/settings` | 先行UIの範囲外（準備中の仮ページ） |
| 404 / 403 / 500 | 存在しない URL（例 `/no-such-page`）／`/forbidden`／画面の描画エラー | 共通エラー画面。ログイン状態を保ったまま、「1つ前の画面に戻る」「今週の記録へ戻る」で戻れる。確定済みの週（`/?date=2026-10-26`）を操作するとスナックバー |

### 認証だけ本物の API につなぐ（A-01〜A-04）

ログイン・登録・ログアウト・起動時のログイン状態の確認は、Laravel の認証 API につながっている（`src/lib/api.ts`。Sanctum の Cookie 認証。`/api/*`・`/sanctum/*` は rewrites で Laravel へ中継）。週の記録・行動の選択肢・診察メモ・アクティベーションなどは、まだモックのまま（再読み込みで元に戻る）。

1. リポジトリ直下で `docker compose up -d`、`docker compose exec php php artisan migrate:fresh --seed`（テストユーザー `taro@example.com` / `password123`）。
2. `frontend/` で `npm run dev`（`.env.local` に `API_BASE_URL=http://localhost:8000`）。
3. `NEXT_PUBLIC_USE_REAL_AUTH=false` にすると、API を使わないモックの認証に戻る（Laravel なしで画面だけ確認したいとき。`fail@example.com` が認証失敗、`locked@example.com` が24時間ロック、`dup@example.com` がメール重複）。

### モックの切り替え

- 画面の左下の「🛠」ボタン（開発ツール）: 記録のシナリオ（標準／空／最大入力／重なる行動）、プレミアムアクセス、モックの「今日」（11/8 にすると週の確定ができる）、ログアウト。`NEXT_PUBLIC_MOCK_TOOLS=false` で非表示。
- バージョン表示は環境変数 `NEXT_PUBLIC_APP_VERSION`（未設定なら出ない）。ビルド時に埋め込まれるので、変えたら再起動する。

### 端末ごとのアクセス

- PC: `http://localhost:3000`
- iOS シミュレータ: `http://localhost:3000`（ホストの localhost に届く）
- Android エミュレータ: `http://10.0.2.2:3000`
- 同じ LAN の実機: `http://<PC の IP>:3000`

### 確認・整形のコマンド

```bash
npx tsc --noEmit   # 型チェック
npm run lint       # ESLint
npm run build      # 本番ビルド（Cache Components 有効）
```

### 構成

```
src/app/            ルート（/login /register / /preview /settings）
src/components/     auth（W-01・W-02）、mobile（W-06）、pc（W-03）、sheet（A4 シートとグラフ）、preview（W-05）、common
src/lib/            日付・時刻・文字数・気分／疲労感の変換・区間の描画計画
src/mocks/          モックデータとシナリオ
src/store/          モックの状態（API をつなぐときは各 action を fetch に置き換える）
src/types/          API の型
```
