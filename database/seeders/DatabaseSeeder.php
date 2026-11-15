<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

/**
 * 【変更】開発・動作確認用のシーダー（ローカルでの検証とフロントの結合テスト用。本番では実行しない）。
 * テストユーザー（taro@example.com / password123）と、登録直後と同じ初期の選択肢8件、
 * 直近2週間分のサンプル記録（日またぎの睡眠、重なる行動、確定済みの週を含む）を作る。
 * 設計: docs/design/tables/ の各テーブル、F-01（登録時に作るもの）。
 */
class DatabaseSeeder extends Seeder
{
    /** 起床の時刻（その日の0時からの分）。日によって少しずらす。 */
    private const WAKE_MINUTES = [390, 420, 450, 405, 435, 480, 420];

    /** 朝の気分・1日の気分・疲労感（5〜100の5刻み）。日によって変える。 */
    private const MOODS = [
        [60, 55, 40], [65, 60, 35], [45, 40, 60], [70, 65, 30], [55, 50, 45],
        [75, 70, 25], [50, 45, 55],
    ];

    /**
     * 開発用のデータを投入する。
     */
    public function run(): void
    {
        if (app()->isProduction()) {
            $this->command?->warn('本番では、開発用のシーダーを実行しません。');

            return;
        }

        $user = User::create([
            'name' => '山田 太郎',
            'email' => 'taro@example.com',
            'password' => 'password123',
        ]);

        // 登録（F-01）と同じ初期データ: 月曜始まり（2000-01-01〜）と、初期の選択肢8件（この順）
        WeekStartSetting::create(['user_id' => $user->id, 'week_start_day' => 1, 'effective_from' => '2000-01-01']);
        $presets = [];
        foreach (ActivityPreset::INITIAL_LABELS as $label) {
            $presets[$label] = ActivityPreset::create([
                'user_id' => $user->id,
                'label' => $label,
                'is_sleep' => $label === '睡眠',
            ]);
        }

        $today = CarbonImmutable::today('Asia/Tokyo');
        $uses = [];
        for ($back = 13; $back >= 0; $back--) {
            $date = $today->subDays($back);
            $isToday = $back === 0;
            foreach ($this->segmentsFor($date, $isToday) as [$start, $end, $content, $sleep, $highlight]) {
                ActivitySegment::create([
                    'user_id' => $user->id,
                    'record_date' => $date->toDateString(),
                    'start_minute' => $start,
                    'end_minute' => $end,
                    'content' => $content,
                    'is_sleep' => $sleep,
                    'is_highlight' => $highlight,
                ]);
                $uses[$content] = ($uses[$content] ?? 0) + 1;
            }
            DailySummary::create(['user_id' => $user->id, 'record_date' => $date->toDateString()] + $this->summaryFor($date, $isToday));
        }

        // 学習の結果（利用回数・最後に使った日時）を、記録の内容に合わせる
        foreach ($uses as $content => $count) {
            if (isset($presets[$content])) {
                $presets[$content]->update(['use_count' => $count, 'last_used_at' => $today->setTime(21, 0)]);
            }
        }

        $this->seedWeeks($user, $today);
    }

    /**
     * 1日の行動の区間（開始分・終了分・内容・睡眠か・強調か）。
     * 夜の睡眠は前夜 23:00〜24:00 と当朝 0:00〜起床の2区間に分ける。昼食はリワーク中に、
     * 夕食は TV と重ねる（同じ時間帯に最大2つ）。
     *
     * @return list<array{int, int, string, bool, bool}>
     */
    private function segmentsFor(CarbonImmutable $date, bool $isToday): array
    {
        $wake = self::WAKE_MINUTES[$date->dayOfWeek];
        $rows = [[0, $wake, '睡眠', true, false], [$wake + 30, $wake + 60, '食事', false, false]];

        if ($date->isWeekday()) {
            $rows[] = [600, 900, 'リワーク', false, false];
            $rows[] = [720, 780, '食事', false, false];
            if ($date->dayOfWeek === 2) {
                $rows[] = [540, 570, '診察', false, true];
            }
            $rows[] = [960, 1020, '家事', false, false];
        } else {
            $rows[] = [600, 660, '散歩', false, false];
            $rows[] = [720, 780, '食事', false, false];
            $rows[] = [840, 930, '家事', false, false];
        }

        if (! $isToday) {
            $rows[] = [1140, 1185, '食事', false, false];
            $rows[] = [1140, 1230, 'TV', false, false];
            $rows[] = [1245, 1275, '入浴', false, false];
            $rows[] = [1380, 1440, '睡眠', true, false];
        }

        usort($rows, fn (array $a, array $b): int => [$a[0], $a[1]] <=> [$b[0], $b[1]]);

        return $rows;
    }

    /**
     * 1日のサマリー（食事は合計70文字以内、日記は90文字以内）。今日は朝の気分だけ。
     *
     * @return array<string, int|string|null>
     */
    private function summaryFor(CarbonImmutable $date, bool $isToday): array
    {
        [$morning, $dayMood, $fatigue] = self::MOODS[$date->dayOfWeek];
        if ($isToday) {
            return ['morning_mood' => $morning];
        }

        return [
            'morning_mood' => $morning,
            'day_mood' => $dayMood,
            'fatigue' => $fatigue,
            'breakfast' => 'トースト、コーヒー',
            'lunch' => $date->isWeekday() ? 'お弁当' : 'うどん',
            'snack' => $date->dayOfWeek === 6 ? 'ヨーグルト' : null,
            'dinner' => '焼き魚、味噌汁',
            'alcohol' => $date->dayOfWeek === 5 ? 'ビール350' : null,
            'diary' => $date->isWeekday() ? 'リワークでいつもどおり過ごせた。夜は早めに休んだ。' : '少しゆっくりできた。散歩で気分転換になった。',
        ];
    }

    /**
     * 週の行を作る。今週は目標だけ、先週以前は所感つきで確定済みにする。
     */
    private function seedWeeks(User $user, CarbonImmutable $today): void
    {
        $thisWeek = $today->startOfWeek(CarbonImmutable::MONDAY);

        Week::create([
            'user_id' => $user->id,
            'start_date' => $thisWeek->toDateString(),
            'weekly_goal' => 'なるべく勉強に集中する',
        ]);

        $last = Week::create([
            'user_id' => $user->id,
            'start_date' => $thisWeek->subWeek()->toDateString(),
            'weekly_goal' => '朝7時に起きる',
            'weekly_reflection' => '早起きは3日できた。来週は夜更かしを減らす。',
        ]);
        // is_confirmed・confirmed_at は一括代入できない（週の確定の Action だけが設定する）ため、直接設定する
        $last->forceFill([
            'is_confirmed' => true,
            'confirmed_at' => $thisWeek->setTime(8, 30)->toDateTimeString(),
        ])->save();
    }
}
