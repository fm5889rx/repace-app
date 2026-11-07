# daily_summaries — テーブル設計

> 共通方針は [00_共通方針.md](00_共通方針.md)。**日次サマリー**（朝の気分・疲労感・1日の気分、食事5項目、日記）。業務ロジックは [F-04](../F-04_3食食事記録・日記入力.md)・[F-05](../F-05_気分・疲労感数値記録.md)、保存の排他と確定チェックは [weeks.md](weeks.md) の 3。

| 項目 | 内容 |
| :--- | :--- |
| 使う機能 | F-04・F-05（保存 R-03）、F-06（グラフ）、F-07・F-08（表示）、F-09（最新の記録日 L の判定）、R-06（日の削除）、R-01（週の取得） |
| モデル | `App\Models\DailySummary` |
| 行数の見込み | 利用者あたり、記録した日の数（1年で最大365行）。1行は最大でも約700バイトで、1人1年で250KB未満 |

## 1. カラム定義

| カラム | 型（Laravel） | DB の型 | NULL | 既定値 | 制約・備考 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| id | `id()` | bigint unsigned | × | 自動採番 | PK |
| user_id | `foreignId('user_id')->constrained()->cascadeOnDelete()` | bigint unsigned | × | | FK → users.id |
| record_date | `date('record_date')` | date | × | | 記録日 |
| morning_mood | `unsignedTinyInteger('morning_mood')->nullable()` | tinyint unsigned | ○ | NULL | 朝の気分（◯）。**5〜100の5の倍数**。未入力は NULL |
| fatigue | `unsignedTinyInteger('fatigue')->nullable()` | tinyint unsigned | ○ | NULL | 疲労感（△）の**強さ**。5〜100の5の倍数（大きいほど強い）。画面の「元気の残量」（100−強さ）への変換は**フロントエンドだけ**で行い、API・DB は強さのまま持つ（F-05 の 2.1） |
| day_mood | `unsignedTinyInteger('day_mood')->nullable()` | tinyint unsigned | ○ | NULL | 1日の気分（％）。5〜100の5の倍数。朝の気分とは別の、その日の総合的な気分 |
| breakfast | `string('breakfast', 100)->nullable()` | varchar(100) | ○ | NULL | 朝食 |
| lunch | `string('lunch', 100)->nullable()` | varchar(100) | ○ | NULL | 昼食 |
| snack | `string('snack', 100)->nullable()` | varchar(100) | ○ | NULL | 間食（昼食と夕食の間） |
| dinner | `string('dinner', 100)->nullable()` | varchar(100) | ○ | NULL | 夕食 |
| alcohol | `string('alcohol', 100)->nullable()` | varchar(100) | ○ | NULL | 飲酒（夕食に含めて扱う。例: ビール500） |
| diary | `string('diary', 90)->nullable()` | varchar(90) | ○ | NULL | 日記。**90文字以内**（印刷を1ページに収めるため） |
| created_at / updated_at | `timestamps()` | timestamp | ○ | | |

- **食事の5項目は `varchar(100)` とし、1項目の上限を設けない。** 制限は「5項目の合計が70文字以内」で、アプリが検証する（DB では表せない。CHECK は使わない）。`varchar(100)` は、1項目に70文字を入れられる余裕をとったもの。
- 文字数はコードポイントで数える（共通方針 4）。日記の改行は、`\r\n` を `\n` にそろえ、**1文字として数える**（画面とサーバーで数え方がずれないように）。

### インデックスと制約

| 名前 | 内容 | 目的 |
| :--- | :--- | :--- |
| PRIMARY | (id) | — |
| daily_summaries_user_id_record_date_unique | UNIQUE (user_id, record_date) | 1日に1行。日の取得・保存、週の範囲の取得（`record_date` の範囲）、最新の記録日 L（`max(record_date)`。F-09）の索引を兼ねる。外部キーの索引も兼ねる（先頭が `user_id`） |
| 外部キー | user_id → users.id（ON DELETE CASCADE） | — |

## 2. 行の作り方と、空の行を残さない規則（Q-86）

| 項目 | 内容 |
| :--- | :--- |
| 作成 | R-03 で、その日の行がなければ作る（UPSERT）。保存の排他と確定チェックは、`weeks` の行のロックで行う（[weeks.md](weeks.md) の 3） |
| 一部の項目だけ更新 | R-03 は、**リクエストに含まれた項目だけ**を更新し、含まれない項目は変えない。値が `null` の項目は消去（NULL にする）。キーがあるか（`array_key_exists`）で区別する（値の `null` と「送っていない」を混同しない） |
| **空の行は消す** | 更新の結果、**9つの値（`morning_mood`・`fatigue`・`day_mood`・食事5項目・`diary`）がすべて NULL になったら、その行を削除する**（F-04 の「空の行を残してよい」を改め、残さない） |
| 理由 | 「記録がある日」の判定（F-09 の最新の記録日 L、R-01 の `summary: null`）を単純にし、DB に意味のない行を増やさないため。行がない日と、すべて空の日は、同じ意味になる |
| 応答 | R-03 は、更新後のその日のサマリー全体を返す（空の行を削除した場合は、すべて null のサマリー。F-04 の出力の形）。R-01 は、行がない日の `summary` を `null` で返す |
| 日の削除 | R-06 は、その日の `activity_segments` と、この表の行を同じトランザクションで物理削除する |

## 3. 検証（R-03）

| 項目 | 規則 | 守る場所 |
| :--- | :--- | :--- |
| `morning_mood`・`fatigue`・`day_mood` | null または整数で、5〜100の5の倍数 | R-03 の FormRequest |
| 食事の各項目 | 前後の空白を除去し、空は null。1項目の上限なし | R-03 の FormRequest |
| **食事の合計** | `breakfast`・`lunch`・`snack`・`dinner`・`alcohol` の文字数の合計が70文字以内。R-03 は一部の項目だけを送るため、**保存済みの行の値と、送られた値を合わせた結果**で検証する（`weeks` の行のロックの中で、保存済みの値を読んでから検証する） | R-03 の Action |
| `diary` | 前後の空白を除去し（空は null）、`\r\n` を `\n` にそろえ、90文字以内 | R-03 の FormRequest |
| 日付 | 2000-01-01〜今日（Asia/Tokyo）を含む週の最終日。確定済みの週は 409（[weeks.md](weeks.md) の 3・4） | R-03 の Action |

- 食事の合計は、文字数が上限を超える保存を DB に通さないための最後の砦であり、画面側（F-04 の 2.2）が上限超過の間は R-03 を送らないことで、通常は 422 にならない。

## 4. 主な問い合わせ

| 場面 | 問い合わせ | 索引 |
| :--- | :--- | :--- |
| 週の取得（R-01） | `where user_id=? and record_date between 開始日 and 終了日`（前後1日は読まない。睡眠は `activity_segments` で計算する） | UNIQUE |
| 日の保存（R-03） | `where user_id=? and record_date=?` で1行取得（なければ作る）、更新または削除 | UNIQUE |
| 日の削除（R-06） | 同上 | UNIQUE |
| 最新の記録日 L（F-09） | `where user_id=?` の `max(record_date)`（空の行は残さないので、そのまま使える） | UNIQUE（先頭2列） |
| グラフ・印刷（F-06・F-07） | R-01 と同じ | UNIQUE |

## 5. 値の例

| id | record_date | morning_mood | fatigue | day_mood | breakfast | lunch | snack | dinner | alcohol | diary |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 201 | 2026-11-03 | 30 | 80 | 35 | NULL | カレースパ | NULL | 豚しゃぶ | ビール500 | ネットスーパーで買い物をした |

- 疲労感 80（強さ）は、画面では「元気の残量 20%（限界…・赤）」と表示される。食事の合計は 5＋3＋5（カレースパ・豚しゃぶ・ビール500）で 13文字（70文字以内）。

## 6. マイグレーションと初期データ

- ファイル: `create_daily_summaries_table`（共通方針 5 の順序 7）。上の列・制約のとおり。
- 初期データはなし。

## 7. テスト観点

| 観点 | 内容 |
| :--- | :--- |
| 一部の項目だけ更新 | 正常: 朝食だけ送っても、昼食・間食・夕食・飲酒・日記・3つの数値が変わらない。`null` を送ると、その項目だけが消える。キーを送らない項目と `null` を送る項目を区別する |
| 空の行を消す | 正常: 最後の項目を `null` にすると行が削除され、R-01 の `summary` が `null`。行がない日と、すべて空の日が同じに扱われる。L（最新の記録日）に数えられない |
| 数値 | 境界: 5・100 は可。0・3・33・105・30.5・"abc" は 422。`fatigue` は強さのまま保存される（残量への変換は DB・API で行わない） |
| 食事の合計 | 境界: 合計70文字ちょうどは可、71文字は 422（保存済みの項目と合わせて超える場合を含む）。1項目に70文字入れても可（1項目の上限なし）。絵文字を含む数え方（コードポイント） |
| 日記 | 境界: 90文字は可・91文字は 422。改行は1文字。`\r\n` は `\n` として数える。空白だけは null |
| 確定・日付 | 異常: 確定済みの週は 409 で DB が変わらない。今週より先・1999-12-31 は 422 |
| 一意・競合 | 異常: 同じ日の R-03 を同時に送っても、行は1つだけ（`weeks` の行のロックで直列化。UNIQUE 違反は 409 に変換される） |
| 日の削除 | 正常: R-06 でこの日の行と区間が消える。他の日・他の利用者は変わらない |
| 他人の分離 | 異常: 他の利用者の同じ日の行が変わらない（`user_id` で絞る） |
| 削除の連鎖 | 正常: users を削除すると行も消える |
