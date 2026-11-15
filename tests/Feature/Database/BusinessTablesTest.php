<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * 【新規作成】業務テーブル5つとモデルが、設計（docs/design/tables/）どおりであることを確かめる。
 * UNIQUE・外部キーの連鎖・label_hash・並び順・一括代入の制限を、異常系を中心に確認する。
 */
class BusinessTablesTest extends TestCase
{
    use RefreshDatabase;

    public function test_主キーと外部キーは_uli_dである(): void
    {
        $user = User::factory()->create();
        $segment = ActivitySegment::factory()->create(['user_id' => $user->id]);

        foreach ([$user->id, $segment->id, $segment->user_id] as $id) {
            $this->assertMatchesRegularExpression('/^[0-9a-hjkmnp-tv-z]{26}$/', $id);
        }
        $this->assertSame($user->id, $segment->user_id);
        $this->assertFalse($user->getIncrementing());
    }

    public function test_続けて作った行のidは作成順に並ぶ(): void
    {
        $user = User::factory()->create();
        foreach (ActivityPreset::INITIAL_LABELS as $label) {
            ActivityPreset::create(['user_id' => $user->id, 'label' => $label]);
        }

        $this->assertSame(
            ActivityPreset::INITIAL_LABELS,
            $user->activityPresets()->orderBy('id')->pluck('label')->all(),
        );
    }

    public function test_各テーブルの列がそろっている(): void
    {
        $columns = [
            'week_start_settings' => ['user_id', 'week_start_day', 'effective_from'],
            'weeks' => ['user_id', 'start_date', 'weekly_goal', 'weekly_reflection', 'is_confirmed', 'confirmed_at'],
            'activity_presets' => ['user_id', 'label', 'label_hash', 'is_sleep', 'use_count', 'last_used_at'],
            'activity_segments' => ['user_id', 'record_date', 'start_minute', 'end_minute', 'content', 'is_sleep', 'is_highlight'],
            'daily_summaries' => ['user_id', 'record_date', 'morning_mood', 'fatigue', 'day_mood', 'breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary'],
        ];
        foreach ($columns as $table => $cols) {
            $this->assertTrue(Schema::hasColumns($table, $cols), "{$table} の列");
        }
    }

    public function test_暗号化に備え_内容の列はtext型である(): void
    {
        $text = [
            'weeks' => ['weekly_goal', 'weekly_reflection'],
            'activity_presets' => ['label'],
            'activity_segments' => ['content'],
            'daily_summaries' => ['breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary'],
            'users' => ['doctor_memo'],
        ];
        foreach ($text as $table => $cols) {
            foreach ($cols as $col) {
                $this->assertContains(
                    strtolower(Schema::getColumnType($table, $col)),
                    ['text', 'longtext', 'mediumtext'],
                    "{$table}.{$col}",
                );
            }
        }
    }

    public function test_同じ利用者の同じ週は二重に作れない(): void
    {
        $user = User::factory()->create();
        Week::factory()->create(['user_id' => $user->id, 'start_date' => '2026-11-02']);

        $this->expectException(QueryException::class);
        Week::factory()->create(['user_id' => $user->id, 'start_date' => '2026-11-02']);
    }

    public function test_別の利用者なら同じ週を持てる(): void
    {
        Week::factory()->count(2)->create(['start_date' => '2026-11-02']);

        $this->assertSame(2, Week::count());
    }

    public function test_同じ日のサマリーは二重に作れない(): void
    {
        $user = User::factory()->create();
        DailySummary::factory()->create(['user_id' => $user->id, 'record_date' => '2026-11-02']);

        $this->expectException(QueryException::class);
        DailySummary::factory()->create(['user_id' => $user->id, 'record_date' => '2026-11-02']);
    }

    public function test_週開始曜日の履歴は同じ日付を二重に持てない(): void
    {
        $user = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'effective_from' => '2000-01-01']);

        $this->expectException(QueryException::class);
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'effective_from' => '2000-01-01']);
    }

    public function test_同じ時間帯の区間は重複して保存できる(): void
    {
        $user = User::factory()->create();
        ActivitySegment::factory()->count(2)->create(['user_id' => $user->id]);

        $this->assertSame(2, $user->activitySegments()->count());
    }

    public function test_選択肢は正規化後の文言が同じなら重複できない(): void
    {
        $user = User::factory()->create();
        ActivityPreset::create(['user_id' => $user->id, 'label' => ActivityPreset::normalizeLabel('tv')]);

        $this->expectException(QueryException::class);
        ActivityPreset::create(['user_id' => $user->id, 'label' => ActivityPreset::normalizeLabel(' TV ')]);
    }

    public function test_label_hashは保存のたびに文言から計算される(): void
    {
        $preset = ActivityPreset::factory()->create(['label' => '散歩']);
        $this->assertSame(ActivityPreset::hashLabel('散歩'), $preset->label_hash);
        $this->assertSame(64, strlen($preset->label_hash));

        $preset->update(['label' => '読書']);
        $this->assertSame(ActivityPreset::hashLabel('読書'), $preset->fresh()->label_hash);
    }

    public function test_別の利用者なら同じ文言の選択肢を持てる(): void
    {
        ActivityPreset::factory()->count(2)->create(['label' => 'TV']);

        $this->assertSame(2, ActivityPreset::count());
    }

    public function test_選択肢の並び順は睡眠が先頭で_回数の多い順(): void
    {
        $user = User::factory()->create();
        ActivityPreset::create(['user_id' => $user->id, 'label' => '食事', 'use_count' => 5]);
        ActivityPreset::create(['user_id' => $user->id, 'label' => '散歩', 'use_count' => 9]);
        ActivityPreset::create(['user_id' => $user->id, 'label' => '睡眠', 'is_sleep' => true, 'use_count' => 0]);
        ActivityPreset::create(['user_id' => $user->id, 'label' => '入浴']);

        $labels = $user->activityPresets()->ordered()->pluck('label')->all();

        $this->assertSame(['睡眠', '散歩', '食事', '入浴'], $labels);
    }

    public function test_確定の状態は一括代入できない(): void
    {
        $week = Week::create([
            'user_id' => User::factory()->create()->id,
            'start_date' => '2026-11-02',
            'is_confirmed' => true,
            'confirmed_at' => '2026-11-09 08:30:00',
        ])->refresh();

        $this->assertFalse($week->is_confirmed);
        $this->assertNull($week->confirmed_at);
    }

    public function test_確定済みの週のファクトリは確定の状態を持つ(): void
    {
        $week = Week::factory()->confirmed()->create()->refresh();

        $this->assertTrue($week->is_confirmed);
        $this->assertNotNull($week->confirmed_at);
    }

    public function test_利用者を削除すると業務データも消える(): void
    {
        $user = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $user->id]);
        Week::factory()->create(['user_id' => $user->id]);
        ActivityPreset::factory()->create(['user_id' => $user->id]);
        ActivitySegment::factory()->create(['user_id' => $user->id]);
        DailySummary::factory()->create(['user_id' => $user->id]);

        $user->delete();

        $this->assertSame(0, WeekStartSetting::count() + Week::count() + ActivityPreset::count()
            + ActivitySegment::count() + DailySummary::count());
    }

    public function test_日付と数値と真偽値がキャストされる(): void
    {
        $segment = ActivitySegment::factory()->sleep(1380, 1440)->create(['record_date' => '2026-11-03'])->refresh();

        $this->assertSame('2026-11-03', $segment->record_date->toDateString());
        $this->assertSame(1380, $segment->start_minute);
        $this->assertTrue($segment->is_sleep);
        $this->assertFalse($segment->is_highlight);
    }
}
