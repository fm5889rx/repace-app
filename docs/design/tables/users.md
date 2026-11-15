# users — テーブル設計

> 共通方針は [00_共通方針.md](00_共通方針.md)。全業務テーブルの親。

| 項目 | 内容 |
| :--- | :--- |
| 使う機能 | F-01（作成）、F-02（ログインで参照）、W-04 のアカウント表示（F-09）、すべての機能（`user_id` の親） |
| モデル | `App\Models\User`（Laravel 標準の `Authenticatable`） |
| 行数の見込み | 利用者数。初期は数名 |

## 1. カラム定義

| カラム | 型（Laravel） | DB の型 | NULL | 既定値 | 制約・備考 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| id | `ulid('id')->primary()` | char(26) | × | モデルが ULID を生成 | PK |
| name | `string('name', 50)` | varchar(50) | × | | ユーザー名（表示名）。**重複可**。前後の空白を除去して保存 |
| email | `string('email')` | varchar(255) | × | | **UNIQUE**。ログイン ID。小文字に正規化して保存 |
| email_verified_at | `timestamp()->nullable()` | timestamp | ○ | NULL | Laravel 標準。メール認証は使わないため常に NULL（Q-79） |
| password | `string('password')` | varchar(255) | × | | bcrypt のハッシュ（60文字）。平文は保存しない |
| remember_token | `rememberToken()` | varchar(100) | ○ | NULL | Laravel 標準。「ログイン状態を保持」は使わないため常に NULL（Q-79） |
| has_premium_access | `boolean('has_premium_access')->default(false)` | tinyint(1) | × | `0`（false） | **PDF の印刷・保存（W-05）を使えるか**（Q-94）。`false`=未アクティベーション（W-05 は「SAMPLE」の透かし付きのプレビュー）、`true`=プレミアムアクセス。招待コードの適用（A-05）で `true` にする。NEXTステップでは、Stripe 決済の結果でも `true` にする |
| doctor_memo | `text('doctor_memo')->nullable()` | text | ○ | NULL | **診察メモ**（F-12。主治医に聞きたいことを書く、本人だけのメモ）。**500文字以内**（コードポイント。前後の空白を除去し、空は NULL。改行は `\n` で1文字）。W-05 の印刷には載せない。**NEXT で暗号化する列**（`encrypted` キャスト。[共通方針 8](00_共通方針.md)）のため、最初から `text` にし、上限は FormRequest だけが守る。`where`・索引に使わない |
| created_at / updated_at | `timestamps()` | timestamp | ○ | | 作成・更新日時 |

### インデックスと制約

| 名前 | 内容 | 目的 |
| :--- | :--- | :--- |
| PRIMARY | (id) | — |
| users_email_unique | UNIQUE (email) | ログインの検索と、メール重複の防止。`utf8mb4_unicode_ci` のため、大文字小文字の違いも重複として拒否する（TiDB で確認済み。設計書 1.7） |

- `varchar(255)` の `email` を `utf8mb4` で索引にすると 1,020 バイトで、MySQL・TiDB の索引の長さの上限内に収まる。

### 持たないもの

| 項目 | 理由 |
| :--- | :--- |
| `role`（権限） | 管理者権限はスコープ外（設計書 5、Q-47） |
| `week_start_day` | 週開始曜日は `week_start_settings`（履歴）で持つ。A-02・A-04 の応答の `week_start_day` は、今日（Asia/Tokyo）に有効な設定から計算して返す |
| `deleted_at` | 論理削除は使わない。退会機能もない |
| `last_login_at` など | 使う機能がない |
| 決済の列（`stripe_id`、`pm_type`、`pm_last_four`、`trial_ends_at` など） | 今は決済を扱わない。Stripe 連携（Laravel Cashier）を入れるときの追加マイグレーションで足す（共通方針 7）。`has_premium_access` と名前が衝突しない |

## 2. 値の取り決め

| 項目 | 取り決め |
| :--- | :--- |
| ユーザー名 | 必須、50文字以内（コードポイントで数える。共通方針 4）。前後の空白を除去 |
| メールアドレス | 必須、メール形式、255文字以内。前後の空白を除去し、**`mb_strtolower` で小文字にしてから**検証・保存・検索する（照合順序と二重に重複を防ぐ） |
| パスワード | 8文字以上。`User` モデルの `password` の `hashed` キャスト（bcrypt）で、保存時に自動でハッシュ化する。ハッシュの強度は `BCRYPT_ROUNDS`（既定12。テストは4に下げる） |
| 応答に出さない列 | `password`、`remember_token`（モデルの `Hidden`） |
| has_premium_access | 登録時は既定値 `false`（Action は指定しない）。`User` モデルで `boolean` にキャストする。A-01・A-02・A-04 の応答の `data` に含める（W-05 のロックの判定に使う）。`true` にするのは A-05（`ActivateAction`）だけ。`false` に戻す操作は設けない。設計は [PDF出力のアクティベーション](../PDF出力のアクティベーション.md) |

## 3. リレーション（Eloquent）

| 関連 | 種類 | 備考 |
| :--- | :--- | :--- |
| `weekStartSettings` | hasMany | `week_start_settings` |
| `weeks` | hasMany | `weeks` |
| `dailySummaries` | hasMany | `daily_summaries` |
| `activitySegments` | hasMany | `activity_segments` |
| `activityPresets` | hasMany | `activity_presets` |

## 4. 主な問い合わせ

| 場面 | 問い合わせ | インデックス |
| :--- | :--- | :--- |
| ログイン（A-02） | `email`（小文字化）で1件取得し、パスワードを照合 | users_email_unique |
| 登録（A-01） | 検証で `email` の重複を確認。作成時の UNIQUE 違反（同時登録）は `QueryException` を Action が捕捉し、422（メール重複）として返す | users_email_unique |
| 認証済みの取得（A-04） | セッションの利用者 ID で主キー検索 | PRIMARY |

## 5. マイグレーション

- ファイル: `database/migrations/0001_01_01_000000_create_users_table.php`（Laravel 標準を**変更**）。
  - `name` を `string('name', 50)` にする。
  - `has_premium_access` を `boolean('has_premium_access')->default(false)` で足す（`password` の後）。
  - `doctor_memo` を `text('doctor_memo')->nullable()` で足す（`has_premium_access` の後。F-12）。
  - `password_reset_tokens` と `sessions` の作成を削除する（共通方針 1）。`down()` も合わせる。
- 開発用・検証用の DB は、`migrate:fresh` で作り直す（まだ本番データはない）。

## 6. 初期データ

- 作らない（利用者は登録 F-01 でだけ作る）。
- テスト用のデータは、`UserFactory`（`name`・`email`・`password`）で作る。公開環境のテスト用アカウントは、デプロイ時に手動で登録する（README に記載。Q-55）。

## 7. テスト観点

| 観点 | 内容 |
| :--- | :--- |
| 重複 | 異常: `A@x.com` を保存後に `a@x.com` を作ると、UNIQUE 違反または検証エラー |
| 同時登録 | 異常: UNIQUE 違反で `QueryException` が起き、Action が 422 に変換する（500 にならない） |
| 長さ | 境界: ユーザー名50文字（可）・51文字（不可）。絵文字を含む50コードポイント（可） |
| パスワード | 正常: `password` がハッシュで保存される。異常: 平文が保存されない、応答に含まれない |
| 正規化 | 正常: 大文字・前後の空白つきのメールが、小文字・空白なしで保存される |
| プレミアムアクセス | 正常: 登録した利用者の `has_premium_access` が `false`。A-05 に正しいコードを送ると `true`。異常: 違うコードでは `false` のまま。他人の値は変えられない（A-05 は本人だけが対象）。応答の `data` に `has_premium_access` が含まれる |
| 診察メモ（F-12） | 正常: A-06 で保存したメモが A-04 で返り、空文字で `NULL` に戻る。境界: 500文字は可・501文字は 422（保存されない）。異常: 未ログインは 401。他の利用者のメモが見えない。W-05 のデータ（R-01）にメモが含まれない |
| 削除の連鎖 | 正常: users を削除すると、子テーブルの行も消える（外部キー。SQLite のテストでは外部キーを有効にして確認） |
