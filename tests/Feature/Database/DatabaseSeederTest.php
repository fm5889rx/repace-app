<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * 【新規作成】開発用シーダーが、設計の不変条件を守ったデータを作ることを確かめる。
 */
class DatabaseSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_テストユーザーと初期の選択肢が作られる(): void
    {
        $this->seed(DatabaseSeeder::class);

        $user = User::where('email', 'taro@example.com')->firstOrFail();
        $this->assertTrue(Hash::check('password123', $user->password));
        $this->assertFalse($user->has_premium_access);
        $this->assertSame(
            ['睡眠', '食事', '入浴', '散歩', '家事', 'TV', 'リワーク', '移動', '外出'],
            $user->activityPresets()->orderBy('id')->pluck('label')->all(),
        );
        $this->assertSame(1, $user->activityPresets()->where('is_sleep', true)->count());
        $this->assertSame('2000-01-01', $user->weekStartSettings()->firstOrFail()->effective_from->toDateString());
    }

    public function test_区間は15分単位で日をまたがず_重なりは2つまで(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (ActivitySegment::all()->groupBy(fn ($s) => $s->record_date->toDateString()) as $date => $segments) {
            foreach ($segments as $s) {
                $this->assertSame(0, $s->start_minute % 15, "{$date} 開始");
                $this->assertSame(0, $s->end_minute % 15, "{$date} 終了");
                $this->assertLessThan($s->end_minute, $s->start_minute);
                $this->assertLessThanOrEqual(1440, $s->end_minute);
            }
            for ($slot = 0; $slot < 96; $slot++) {
                $count = $segments->filter(fn ($s) => $s->start_minute <= $slot * 15 && $slot * 15 < $s->end_minute)->count();
                $this->assertLessThanOrEqual(2, $count, "{$date} の枠 {$slot}");
            }
        }
    }

    public function test_重なる行動と日またぎの睡眠を含む(): void
    {
        $this->seed(DatabaseSeeder::class);

        $date = ActivitySegment::where('content', 'TV')->firstOrFail()->record_date;
        $day = ActivitySegment::whereDate('record_date', $date)->get();
        $this->assertTrue($day->contains(fn ($s) => $s->content === '食事' && $s->start_minute === 1140));
        $this->assertTrue($day->contains(fn ($s) => $s->is_sleep && $s->end_minute === 1440));
        $this->assertTrue($day->contains(fn ($s) => $s->is_sleep && $s->start_minute === 0));
    }

    public function test_サマリーは範囲と文字数の上限を守る(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (DailySummary::all() as $s) {
            foreach (['morning_mood', 'fatigue', 'day_mood'] as $col) {
                if ($s->{$col} !== null) {
                    $this->assertSame(0, $s->{$col} % 5);
                    $this->assertGreaterThanOrEqual(5, $s->{$col});
                    $this->assertLessThanOrEqual(100, $s->{$col});
                }
            }
            $meals = collect(['breakfast', 'lunch', 'snack', 'dinner', 'alcohol'])->sum(fn ($k) => mb_strlen((string) $s->{$k}));
            $this->assertLessThanOrEqual(70, $meals);
            $this->assertLessThanOrEqual(90, mb_strlen((string) $s->diary));
        }
    }

    public function test_先週は確定済み_今週は未確定(): void
    {
        $this->seed(DatabaseSeeder::class);

        $weeks = Week::orderBy('start_date')->get();
        $this->assertCount(2, $weeks);
        $this->assertTrue($weeks[0]->is_confirmed);
        $this->assertNotNull($weeks[0]->confirmed_at);
        $this->assertNotNull($weeks[0]->weekly_reflection);
        $this->assertFalse($weeks[1]->is_confirmed);
    }

    public function test_選択肢の利用回数は記録の内容と合っている(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(
            ActivitySegment::where('content', 'TV')->count(),
            ActivityPreset::where('label', 'TV')->firstOrFail()->use_count,
        );
    }
}
