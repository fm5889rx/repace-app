# weeks — テーブル設計

> 共通方針は [00_共通方針.md](00_共通方針.md)。週ごとの目標・所感と、**週の確定（完成）の状態**を持つ。業務ロジックは [F-10](../F-10_1週間の所感入力.md)・[F-11](../F-11_週の確定.md)。

| 項目 | 内容 |
| :--- | :--- |
| 使う機能 | F-10（目標・所感）、F-11（確定）、F-03〜F-05（書き込み前の確定チェック）、F-07・F-08（表示）、F-09（最新の記録日 L の判定） |
| モデル | `App\Models\Week` |
| 行数の見込み | 利用者あたり、記録した週の数（1年で約52行） |

## 1. カラム定義

| カラム | 型（Laravel） | DB の型 | NULL | 既定値 | 制約・備考 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| id | `ulid('id')->primary()` | char(26) | × | モデルが ULID を生成 | PK |
| user_id | `foreignUlid('user_id')->constrained()->cascadeOnDelete()` | char(26) | × | | FK → users.id |
| start_date | `date('start_date')` | date | × | | 対象週の開始日。**その週の開始日を `week_start_settings` から計算した値と一致させる**（保存時に検証） |
| weekly_goal | `text('weekly_goal')->nullable()` | text | ○ | NULL | 今週の目標（40文字以内。空は NULL）。**NEXT で暗号化**（`encrypted` キャスト）。上限は FormRequest だけが守る（[共通方針 8](00_共通方針.md)） |
| weekly_reflection | `text('weekly_reflection')->nullable()` | text | ○ | NULL | 今週の所感（250文字以内。空は NULL。確定には必須）。**NEXT で暗号化**。上限は FormRequest だけが守る |
| is_confirmed | `boolean('is_confirmed')->default(false)` | tinyint(1) | × | false | 週を確定（完成）したか。true の週は書き込み不可（409）。**false に戻す手段はない** |
| confirmed_at | `dateTime('confirmed_at')->nullable()` | datetime | ○ | NULL | 確定した日時（Asia/Tokyo の時刻）。未確定は NULL |
| created_at / updated_at | `timestamps()` | timestamp | ○ | | |

### インデックスと制約

| 名前 | 内容 | 目的 |
| :--- | :--- | :--- |
| PRIMARY | (id) | — |
| weeks_user_id_start_date_unique | UNIQUE (user_id, start_date) | 1つの週に1行。週の検索（`user_id` と `start_date`）、最新の週の検索（`max(start_date)`）の索引を兼ねる |
| 外部キー | user_id → users.id（ON DELETE CASCADE） | UNIQUE の先頭が `user_id` のため、外部キー用の索引は別に要らない |

### 持たないもの

| 項目 | 理由 |
| :--- | :--- |
| `end_date` | 週の終わりは、`week_start_settings` から計算できる（次の設定の前日で切れるため、保存すると設定の変更とずれる）。設計書 5.2 |
| 週の日数 | 同上 |

## 2. 不変条件

| # | 不変条件 | 守る場所 |
| :--- | :--- | :--- |
| 1 | 1つの週に1行（`(user_id, start_date)` が一意） | UNIQUE 制約 |
| 2 | `is_confirmed` = true ⇔ `confirmed_at` が NULL でない。R-07 の Action だけが両方を同時に設定し、他は更新しない | R-07 の Action（`is_confirmed` を一括代入の対象にしない） |
| 3 | `is_confirmed` = true の行は、`weekly_goal`・`weekly_reflection`・`is_confirmed`・`confirmed_at` を変更しない。`weekly_reflection` は空でない | 書き込み系 API の確定チェックと R-07 の検証 |
| 4 | 行がない週は「未確定・目標なし・所感なし」と同じ意味で扱う（R-01 は行がなくてもエラーにしない） | R-01 の Action |
| 5 | **データを持つ行**（目標・所感がある、または確定済み）の `start_date` は、`week_start_settings` を変更しても、その週の開始日として有効なままである | F-09 の P の検査と L の定義（下の 4） |

## 3. 行の作り方と、確定済みかどうかの確認（競合の防止）

行は、必要になったときに作る（遅延作成）。**書き込み系 API（R-02・R-03・R-04・R-06）と R-07 は、書き込みの前に、対象の週の `weeks` の行を作ってロックし、確定済みかを確認する**。

**共通の手順（トランザクションの中）**

1. 対象の日付（または週）から、その週の開始日 S を計算する（`WeekCalendar`。[week_start_settings.md](week_start_settings.md)）。
2. `(user_id, S)` の行を取得する。なければ作る（`is_confirmed`=false。目標・所感は NULL）。同時に別の処理が作って UNIQUE 違反になったときは、エラーにせず、取得し直す。
3. その行を `lockForUpdate()` で取得し直す（同じ週への書き込みを直列にする。TiDB は悲観ロック）。
4. `is_confirmed` が true なら **409**（変更しない）。
5. 書き込みを行う。トランザクションを終える。

- こうしておくと、R-07 の確定と入力の保存が同時に来ても、先に行をロックした側が先に終わり、確定後の保存が紛れ込まない。
- R-01（表示）は行を作らず、ロックもしない。
- 保存のたびに `weeks` の行の取得（と、なければ1回の作成）が増える。1週に1行しか作られないため、行数は増えない。
- 目標・所感のない「空の行」が残ることがある（入力の保存で作られただけの週）。意味はなく、害もない。そのため **F-09 の最新の記録日 L は、`weeks.start_date` の最大値を、データを持つ行（目標・所感のどちらかがある、または `is_confirmed`=true）だけで数える**（F-09 を修正）。

## 4. 書き込みの対象日の範囲（Q-81）

未来の日付への書き込みで、週の履歴（L）が壊れないように、API で制限する。

| 項目 | 内容 |
| :--- | :--- |
| 上限 | 書き込みの対象日（R-02・R-03・R-06 は `{date}`、R-04・R-07 は `{start_date}`）が、**今日（Asia/Tokyo）を含む週の最終日より後**なら **422**。今週の今日より後の日は入力できる（W-03・W-06 の現在の動作と同じ） |
| 下限 | 2000-01-01（`week_start_settings` の最初の行の `effective_from`）より前は 422 |
| 文言 | 「この日付はまだ入力できません。今週までの日付を指定してください。」（設計書 3.4） |
| R-01（表示） | 制限しない（未来の日付は空の週を返す。2100-12-31 まで） |
| R-07 | 週の最終日が今日より前（最終日の翌日以降）でないと確定できない（F-11。従来どおり） |

これにより、`weeks`・`daily_summaries`・`activity_segments` の最新の日付は、**今日を含む週の最終日以前**に収まる。

## 5. 主な問い合わせ

| 場面 | 問い合わせ | 索引 |
| :--- | :--- | :--- |
| 週の取得（R-01） | `where user_id=? and start_date=?`（行なしは空として扱う） | UNIQUE |
| 書き込み前の確認・R-04・R-07 | 上の 3 の手順（作成→`lockForUpdate`） | UNIQUE |
| 最新の記録日 L（F-09） | データを持つ行の `max(start_date)`（`where user_id=?` かつ（目標・所感のどちらかが NULL でない、または `is_confirmed`=true）） | UNIQUE（先頭が user_id） |
| 今日を含む週が確定済みか（P の計算） | 今日を含む週の `start_date` で1行取得 | UNIQUE |

## 6. 値の例

| id | user_id | start_date | weekly_goal | weekly_reflection | is_confirmed | confirmed_at |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| 10 | 1 | 2026-10-26 | 朝7時に起きる | 早起きは3日できた。来週は夜更かしを減らす。 | 1 | 2026-11-02 08:30:00 |
| 11 | 1 | 2026-11-02 | NULL | NULL | 0 | NULL |

- 10 は確定済みの週。11 は入力の保存で作られただけの空の行（未確定。L には数えない）。

## 7. マイグレーションと初期データ

- ファイル: `create_weeks_table`（共通方針 5 の順序 4）。上の列と制約のとおり。
- 初期データはなし。

## 8. テスト観点

| 観点 | 内容 |
| :--- | :--- |
| 遅延作成 | 正常: R-02・R-03・R-04・R-06 の初回で行が1つ作られ、2回目以降は増えない。R-01 だけでは作られない |
| 一意 | 異常: 同じ `(user_id, start_date)` の同時作成で UNIQUE 違反になっても、エラーにならず1行になる |
| 確定チェック | 異常: 確定済みの週への R-02・R-03・R-04・R-06 が 409 で、DB が変わらない |
| 競合 | 異常: R-07 と R-02 を同時に送っても、確定後に区間が保存されない（先に行をロックした側が先に終わる）。テストでは、確定後に R-02 を呼ぶと 409 になること |
| 確定の整合 | 正常: R-07 で `is_confirmed`=true と `confirmed_at` が同時に入る。異常: 確定後に目標・所感を変えられない。所感が空だと 422 |
| 日付の範囲 | 境界: 今週の最終日は可、その翌日は 422。2000-01-01 は可、1999-12-31 は 422。今日より後で今週の日は可 |
| 空の行と L | 正常: 目標・所感がなく未確定の行は L に数えない。目標だけがある行は数える。確定済みの行は数える |
| 週の開始日 | 異常: 週の途中の日付の `start_date` で R-04・R-07 が 422 |
| 他人の分離 | 異常: 他の利用者の同じ `start_date` の行が変わらない |
| 削除の連鎖 | 正常: users を削除すると行も消える |
