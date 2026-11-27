<?php

declare(strict_types=1);

namespace Tests\Feature\Models;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 【新規作成】モデルのリレーションの Feature テスト。
 * 利用者から各データが取れること、各データから持ち主が取れること、他人のデータが混ざらないことを確かめる。
 */
class RelationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_利用者から自分のデータだけが取れる(): void
    {
        $me = User::factory()->create();
        $other = User::factory()->create();
        $week = Week::create(['user_id' => $me->id, 'start_date' => '2026-11-16']);
        $segment = ActivitySegment::create(['user_id' => $me->id, 'record_date' => '2026-11-16', 'start_minute' => 0, 'end_minute' => 60, 'content' => '睡眠']);
        $summary = DailySummary::create(['user_id' => $me->id, 'record_date' => '2026-11-16']);
        $preset = ActivityPreset::create(['user_id' => $me->id, 'label' => '散歩']);
        $setting = WeekStartSetting::create(['user_id' => $me->id, 'week_start_day' => 1, 'effective_from' => '2026-11-16']);
        Week::create(['user_id' => $other->id, 'start_date' => '2026-11-16']);

        $this->assertSame([$week->id], $me->weeks()->pluck('id')->all());
        $this->assertSame([$segment->id], $me->activitySegments()->pluck('id')->all());
        $this->assertSame([$summary->id], $me->dailySummaries()->pluck('id')->all());
        $this->assertSame([$preset->id], $me->activityPresets()->pluck('id')->all());
        $this->assertSame([$setting->id], $me->weekStartSettings()->pluck('id')->all());
        $this->assertCount(0, $other->activityPresets);
    }

    public function test_各データから持ち主の利用者が取れる(): void
    {
        $user = User::factory()->create();
        $models = [
            Week::create(['user_id' => $user->id, 'start_date' => '2026-11-16']),
            ActivitySegment::create(['user_id' => $user->id, 'record_date' => '2026-11-16', 'start_minute' => 0, 'end_minute' => 60, 'content' => '睡眠']),
            DailySummary::create(['user_id' => $user->id, 'record_date' => '2026-11-16']),
            ActivityPreset::create(['user_id' => $user->id, 'label' => '散歩']),
            WeekStartSetting::create(['user_id' => $user->id, 'week_start_day' => 1, 'effective_from' => '2026-11-16']),
        ];

        foreach ($models as $model) {
            $this->assertTrue($model->user->is($user), class_basename($model).' の持ち主が一致しない');
        }
    }
}
