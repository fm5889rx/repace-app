<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * 【新規作成】app/Console/Commands/CheckDbCompatibility.php
 * テーブル設計で「前提にしたが実機では確認していない点」を、接続中の DB（TiDB・MySQL・SQLite）で確かめる
 * 開発用コマンド（チェックリスト Q-88 の (1)〜(7)）。
 * 確認用の利用者を1人作り、その人のデータだけで試し、最後に消す。
 * 使い方: php artisan db:check-compat（本番の TiDB に向けるときは、環境変数を本番の値にして実行する）。
 */
class CheckDbCompatibility extends Command
{
    protected $signature = 'db:check-compat {--hold= : 内部用。週の行を指定の秒数ロックして待つ} {--seconds=4}';

    protected $description = 'DB 固有の挙動（行ロック・索引・並べ替え・照合順序・日時・文字数・連鎖削除）を確かめる';

    private int $failures = 0;

    /**
     * 実行の入口。--hold が付いていれば、ロックを持つだけの子プロセスとして動く。
     */
    public function handle(): int
    {
        if ($this->option('hold') !== null) {
            return $this->holdLock((string) $this->option('hold'), (int) $this->option('seconds'));
        }

        $this->info('接続: '.DB::connection()->getDriverName().' / '.config('database.connections.'.config('database.default').'.host', 'file'));
        $user = User::create(['name' => '確認用', 'email' => 'compat-'.Str::lower(Str::random(8)).'@example.test', 'password' => 'Passw0rd-compat']);

        try {
            $week = Week::create(['user_id' => $user->id, 'start_date' => '2026-11-16']);
            $this->checkLock($user, $week);
            $this->checkIndexes($user, $week);
            $this->checkOrdering($user);
            $this->checkCollation($user);
            $this->checkDatetime($week);
            $this->checkCharacters($user);
            $this->checkCascade($user);
        } finally {
            $this->cleanup($user);
        }

        $this->line('');
        $this->line($this->failures === 0 ? '結果: すべて OK' : "結果: NG が {$this->failures} 件");

        return $this->failures === 0 ? self::SUCCESS : self::FAILURE;
    }

    /**
     * (1) 行ロックと直列化: 別プロセスが週の行を握っている間、こちらの lockForUpdate が待たされること。
     */
    private function checkLock(User $user, Week $week): void
    {
        $this->section('(1) 行ロックと直列化（lockForUpdate）');
        $process = proc_open(
            [PHP_BINARY, base_path('artisan'), 'db:check-compat', '--hold='.$week->id, '--seconds=4'],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
            base_path(),
        );
        if (! is_resource($process)) {
            $this->ng('子プロセスを起動できなかった');

            return;
        }
        $line = (string) fgets($pipes[1]);
        if (! str_contains($line, 'locked')) {
            $this->ng('子プロセスがロックを取れなかった: '.$line.stream_get_contents($pipes[2]));
            proc_close($process);

            return;
        }
        DB::disconnect();
        $start = microtime(true);
        DB::transaction(fn () => Week::whereKey($week->id)->lockForUpdate()->firstOrFail());
        $waited = microtime(true) - $start;
        proc_close($process);
        $this->verdict($waited >= 2.5, sprintf('別の接続がロック中に、待たされた時間 %.1f 秒（約4秒の保持が終わるまで待つのが正しい）', $waited));
    }

    /**
     * 子プロセス側: 週の行をロックして、指定秒数そのままにする。
     */
    private function holdLock(string $weekId, int $seconds): int
    {
        DB::transaction(function () use ($weekId, $seconds): void {
            Week::whereKey($weekId)->lockForUpdate()->firstOrFail();
            $this->line('locked');
            sleep($seconds);
        });

        return self::SUCCESS;
    }

    /**
     * (2) 索引の利用: 週の取得・日の保存・最新の記録日の問い合わせの実行計画に、索引の名前が出ること。
     */
    private function checkIndexes(User $user, Week $week): void
    {
        $this->section('(2) 索引の利用（EXPLAIN）');
        ActivitySegment::create(['user_id' => $user->id, 'record_date' => '2026-11-16', 'start_minute' => 0, 'end_minute' => 60, 'content' => '睡眠']);
        DailySummary::create(['user_id' => $user->id, 'record_date' => '2026-11-16']);

        $cases = [
            ['週の取得', Week::where('user_id', $user->id)->where('start_date', '2026-11-16'), 'weeks_user_id_start_date_unique'],
            ['日の区間の取得', ActivitySegment::where('user_id', $user->id)->where('record_date', '2026-11-16')->orderBy('start_minute'), 'activity_segments_user_date_start_end_index'],
            ['日の記録の取得', DailySummary::where('user_id', $user->id)->where('record_date', '2026-11-16'), 'daily_summaries_user_id_record_date_unique'],
            ['最新の記録日', ActivitySegment::where('user_id', $user->id)->orderByDesc('record_date')->limit(1), 'activity_segments_user_date_start_end_index'],
        ];
        foreach ($cases as [$name, $query, $index]) {
            $plan = json_encode($query->explain()->all(), JSON_UNESCAPED_UNICODE);
            $this->verdict(str_contains((string) $plan, $index), "{$name}: ".($this->planSummary((string) $plan, $index)));
        }
    }

    private function planSummary(string $plan, string $index): string
    {
        return str_contains($plan, $index) ? "索引 {$index} を使う" : '索引が出ていない → '.mb_substr($plan, 0, 300);
    }

    /**
     * (3) 並べ替え: orderByDesc('last_used_at') で、NULL が最後になること。
     */
    private function checkOrdering(User $user): void
    {
        $this->section('(3) 並べ替え（NULL が最後）');
        foreach ([['A', null], ['B', '2026-11-10 10:00:00'], ['C', '2026-11-12 10:00:00'], ['D', null]] as [$label, $at]) {
            ActivityPreset::create(['user_id' => $user->id, 'label' => $label, 'last_used_at' => $at]);
        }
        $order = ActivityPreset::where('user_id', $user->id)->orderByDesc('last_used_at')->orderBy('label')->pluck('label')->implode('');
        $this->verdict($order === 'CBAD', "orderByDesc('last_used_at') の結果: {$order}（期待: CBAD）");
    }

    /**
     * (4) 照合順序: メールの一意は大文字小文字を区別しない。選択肢の重複は label_hash で、全角・半角を区別する。
     */
    private function checkCollation(User $user): void
    {
        $this->section('(4) 照合順序（utf8mb4_unicode_ci）');
        $email = 'Case-'.Str::lower(Str::random(6)).'@Example.test';
        User::create(['name' => '大文字', 'email' => $email, 'password' => 'Passw0rd-compat']);
        try {
            User::create(['name' => '小文字', 'email' => Str::lower($email), 'password' => 'Passw0rd-compat']);
            $this->ng('大文字小文字違いのメールが、別のものとして保存できてしまった');
        } catch (UniqueConstraintViolationException) {
            $this->ok('メール: 大文字小文字違いは一意制約に当たる');
        }
        User::where('email', $email)->delete();

        $hashes = array_map(fn (string $s): string => ActivityPreset::hashLabel(ActivityPreset::normalizeLabel($s)), ['ＴＶ', 'TV', 'ひらがな', 'ヒラガナ']);
        $this->verdict(count(array_unique($hashes)) === 4, '選択肢: 全角と半角、ひらがなとカタカナは別の label_hash になる');
        ActivityPreset::create(['user_id' => $user->id, 'label' => 'ＴＶ']);
        ActivityPreset::create(['user_id' => $user->id, 'label' => 'TV']);
        $this->ok('選択肢: 全角「ＴＶ」と半角「TV」を両方保存できた');
        try {
            ActivityPreset::create(['user_id' => $user->id, 'label' => 'TV']);
            $this->ng('同じ文言の選択肢が重複して保存できてしまった');
        } catch (UniqueConstraintViolationException) {
            $this->ok('選択肢: 同じ文言は一意制約に当たる');
        }
    }

    /**
     * (5) 日時: datetime（Asia/Tokyo の時刻）が、保存したとおりに読み戻せること。
     */
    private function checkDatetime(Week $week): void
    {
        $this->section('(5) 日時（datetime / timestamp）');
        $week->forceFill(['is_confirmed' => true, 'confirmed_at' => '2026-11-18 23:59:59'])->save();
        $fresh = Week::findOrFail($week->id);
        $this->verdict($fresh->confirmed_at?->format('Y-m-d H:i:s') === '2026-11-18 23:59:59', 'confirmed_at: '.$fresh->confirmed_at?->format('Y-m-d H:i:s').' （期待: 2026-11-18 23:59:59）');
        $this->verdict($fresh->confirmed_at?->timezone->getName() === config('app.timezone'), 'タイムゾーン: '.$fresh->confirmed_at?->timezone->getName());
        $this->verdict($fresh->start_date->format('Y-m-d') === '2026-11-16', 'start_date（date）: '.$fresh->start_date->format('Y-m-d'));
        $diff = abs(now()->diffInSeconds($fresh->created_at, true));
        $this->verdict($diff < 60, "created_at と現在時刻のずれ: {$diff} 秒（9時間などのずれがないこと）");
    }

    /**
     * (6) 文字数: 絵文字・結合文字・全角を含む文字列の数え方が、PHP（mb_strlen）と DB への保存で一致すること。
     */
    private function checkCharacters(User $user): void
    {
        $this->section('(6) 文字数（コードポイント）');
        $samples = ['絵文字' => str_repeat('😀', 50), '全角' => str_repeat('あ', 50), '結合文字' => str_repeat("e\u{0301}", 25), '混在' => str_repeat('a😀あ', 16).'ab'];
        foreach ($samples as $name => $text) {
            $points = count(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: []);
            $this->verdict(mb_strlen($text) === $points && $points === 50, "{$name}: mb_strlen=".mb_strlen($text)." / コードポイント={$points}（期待: 50。画面の Array.from も同じ数え方）");
            $user->forceFill(['name' => $text])->save();
            $back = User::findOrFail($user->id)->name;
            $this->verdict($back === $text, "{$name}: varchar(50) に50文字を保存して、そのまま読み戻せる");
        }
        $long = str_repeat('😀', 500);
        $segment = ActivitySegment::create(['user_id' => $user->id, 'record_date' => '2026-11-17', 'start_minute' => 0, 'end_minute' => 60, 'content' => $long]);
        $this->verdict(ActivitySegment::findOrFail($segment->id)->content === $long, 'text 列に絵文字500文字を保存して、そのまま読み戻せる');
    }

    /**
     * (7) 外部キーの連鎖削除: 利用者を消すと、関連する行がすべて消えること。
     */
    private function checkCascade(User $user): void
    {
        $this->section('(7) 外部キーの連鎖削除');
        WeekStartSetting::create(['user_id' => $user->id, 'week_start_day' => 1, 'effective_from' => '2026-11-16']);
        $tables = [Week::class, ActivitySegment::class, DailySummary::class, ActivityPreset::class, WeekStartSetting::class];
        $before = array_map(fn (string $m): int => $m::where('user_id', $user->id)->count(), $tables);
        User::whereKey($user->id)->delete();
        foreach ($tables as $i => $model) {
            $left = $model::where('user_id', $user->id)->count();
            $this->verdict($left === 0, class_basename($model)." : 削除前 {$before[$i]} 行 → 削除後 {$left} 行");
        }
    }

    /**
     * 連鎖削除が効かない DB でも、確認用のデータが残らないように、行を直接消す。
     */
    private function cleanup(User $user): void
    {
        try {
            foreach ([Week::class, ActivitySegment::class, DailySummary::class, ActivityPreset::class, WeekStartSetting::class] as $model) {
                $model::where('user_id', $user->id)->delete();
            }
            User::whereKey($user->id)->delete();
        } catch (Throwable $e) {
            $this->warn('後始末に失敗: '.$e->getMessage());
        }
    }

    private function section(string $title): void
    {
        $this->line('');
        $this->line("■ {$title}");
    }

    private function ok(string $message): void
    {
        $this->line("  OK  {$message}");
    }

    private function ng(string $message): void
    {
        $this->failures++;
        $this->line("  NG  {$message}");
    }

    private function verdict(bool $passed, string $message): void
    {
        $passed ? $this->ok($message) : $this->ng($message);
    }
}
