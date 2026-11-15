<?php

declare(strict_types=1);

namespace Tests\Feature\Services;

use App\Models\User;
use App\Models\WeekStartSetting;
use App\Services\WeekCalendar;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * 【新規作成】週の区切りの計算（設計書 5.2 の週の求め方）のテスト。
 * 開始曜日の切り替えで、切り替え前の最後の週だけが短くなること、過去の週が変わらないことを確かめる。
 */
class WeekCalendarTest extends TestCase
{
    use RefreshDatabase;

    private WeekCalendar $calendar;

    protected function setUp(): void
    {
        parent::setUp();
        $this->calendar = new WeekCalendar;
    }

    private function week(User $user, string $date): string
    {
        $range = $this->calendar->weekContaining($this->calendar->settingsOf($user), Carbon::parse($date));

        return $range->start->toDateString().'〜'.$range->end->toDateString().'/'.$range->weekStartDay;
    }

    public function test_月曜始まりの週は7日(): void
    {
        $user = $this->signIn();

        $this->assertSame('2026-11-16〜2026-11-22/1', $this->week($user, '2026-11-16'));
        $this->assertSame('2026-11-16〜2026-11-22/1', $this->week($user, '2026-11-18'));
        $this->assertSame('2026-11-16〜2026-11-22/1', $this->week($user, '2026-11-22'));
        $this->assertSame('2026-11-23〜2026-11-29/1', $this->week($user, '2026-11-23'));
    }

    public function test_日曜始まりの設定では日曜が週の初日(): void
    {
        $user = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 0]);

        $this->assertSame('2026-11-15〜2026-11-21/0', $this->week($user, '2026-11-18'));
    }

    public function test_開始曜日を切り替える直前の週だけが短くなる(): void
    {
        $user = $this->signIn();
        // 週の開始日に水曜（11/18）を選んだ設定（選んだ日の曜日が、開始曜日になる。3=水）
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-18']);

        // 切り替え前の最後の週は、切り替え日の前日（11/17）までの2日間
        $this->assertSame('2026-11-16〜2026-11-17/1', $this->week($user, '2026-11-16'));
        $this->assertSame('2026-11-16〜2026-11-17/1', $this->week($user, '2026-11-17'));
        // 切り替え日以降は、水曜始まりの7日の週
        $this->assertSame('2026-11-18〜2026-11-24/3', $this->week($user, '2026-11-18'));
        $this->assertSame('2026-11-18〜2026-11-24/3', $this->week($user, '2026-11-24'));
        $this->assertSame('2026-11-25〜2026-12-01/3', $this->week($user, '2026-11-25'));
    }

    public function test_過去の週はあとから設定を変えても変わらない(): void
    {
        $user = $this->signIn();
        $before = $this->week($user, '2026-11-04');

        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 2, 'effective_from' => '2026-12-01']);

        $this->assertSame($before, $this->week($user, '2026-11-04'));
    }

    public function test_履歴がないときは月曜始まり(): void
    {
        $user = User::factory()->create();

        $this->assertSame('2026-11-16〜2026-11-22/1', $this->week($user, '2026-11-18'));
    }

    public function test_今日を含む週の最終日が書き込みの上限になる(): void
    {
        $user = $this->signIn();
        $this->today('2026-11-18 09:00:00');

        $this->assertSame('2026-11-22', $this->calendar->lastAllowedDate($this->calendar->settingsOf($user))->toDateString());
    }

    public function test_今日は日本時間で決まる(): void
    {
        $user = $this->signIn();
        // UTC では日曜（11/22）の16:00 だが、日本時間では月曜（11/23）の1:00
        Carbon::setTestNow(Carbon::parse('2026-11-22 16:00:00', 'UTC'));

        $this->assertSame('2026-11-29', $this->calendar->lastAllowedDate($this->calendar->settingsOf($user))->toDateString());
    }

    public function test_今日に有効な開始曜日(): void
    {
        $user = $this->signIn();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 5, 'effective_from' => '2026-11-20']);
        $this->today();

        $this->assertSame(1, $this->calendar->weekStartDayOn($user));
        $this->assertSame(5, $this->calendar->weekStartDayOn($user, Carbon::parse('2026-11-20')));
    }
}
