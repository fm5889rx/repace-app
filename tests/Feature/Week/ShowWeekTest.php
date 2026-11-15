<?php

declare(strict_types=1);

namespace Tests\Feature\Week;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-01 週の取得の Feature テスト（設計書 5.2、docs/design/F-03）。
 * 週またぎの睡眠の計算、今週より先・2000-01-01 より前・不正な日付の 422、データの分離、クエリ数を確かめる。
 */
class ShowWeekTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today(); // 2026-11-16（月）。今週は 11/16〜11/22
    }

    private function show(string $date): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->getJson("/api/v1/weeks/{$date}");
    }

    private function seg(User $user, string $date, int $start, int $end, string $content = '診察', bool $sleep = false, bool $hl = false): void
    {
        ActivitySegment::factory()->create([
            'user_id' => $user->id, 'record_date' => $date, 'start_minute' => $start, 'end_minute' => $end,
            'content' => $content, 'is_sleep' => $sleep, 'is_highlight' => $hl,
        ]);
    }

    public function test_週の全データを設計どおりの形で返す(): void
    {
        $user = $this->signIn();
        $this->seg($user, '2026-11-16', 540, 570, '診察', false, true);
        $this->seg($user, '2026-11-16', 0, 450, '睡眠', true);
        DailySummary::factory()->create(['user_id' => $user->id, 'record_date' => '2026-11-16', 'lunch' => 'カレースパ']);
        Week::factory()->create(['user_id' => $user->id, 'start_date' => '2026-11-16', 'weekly_goal' => '朝7時に起きる']);

        $response = $this->show('2026-11-18')->assertOk();

        $response->assertJsonPath('data.start_date', '2026-11-16')
            ->assertJsonPath('data.end_date', '2026-11-22')
            ->assertJsonPath('data.week_start_day', 1)
            ->assertJsonPath('data.weekly_goal', '朝7時に起きる')
            ->assertJsonPath('data.weekly_reflection', null)
            ->assertJsonPath('data.is_confirmed', false)
            ->assertJsonPath('data.confirmed_at', null);
        $this->assertCount(7, $response->json('data.days'));
        $day = $response->json('data.days.0');
        $this->assertSame('2026-11-16', $day['date']);
        // 区間は開始の昇順で、時刻は HH:MM
        $this->assertSame(
            [['start' => '00:00', 'end' => '07:30', 'content' => '睡眠', 'is_sleep' => true, 'is_highlight' => false],
                ['start' => '09:00', 'end' => '09:30', 'content' => '診察', 'is_sleep' => false, 'is_highlight' => true]],
            $day['segments'],
        );
        $this->assertSame(7.5, $day['sleep_hours']);
        $this->assertSame('カレースパ', $day['summary']['lunch']);
        $this->assertSame(['morning_mood', 'fatigue', 'day_mood', 'breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary'], array_keys($day['summary']));
    }

    public function test_記録のない日は区間が空で睡眠0でサマリーはnull(): void
    {
        $this->signIn();

        $day = $this->show('2026-11-16')->assertOk()->json('data.days.2');

        $this->assertSame([], $day['segments']);
        $this->assertSame(0, $day['sleep_hours']);
        $this->assertNull($day['summary']);
    }

    public function test_週の行がなくてもエラーにならず_行も作られない(): void
    {
        $this->signIn();

        $this->show('2026-11-16')->assertOk()->assertJsonPath('data.is_confirmed', false);
        $this->assertSame(0, Week::count());
    }

    public function test_確定済みの週は確定の状態と日時を返す(): void
    {
        $user = $this->signIn();
        Week::factory()->confirmed()->create(['user_id' => $user->id, 'start_date' => '2026-11-09']);

        $this->show('2026-11-10')->assertOk()
            ->assertJsonPath('data.is_confirmed', true)
            ->assertJsonPath('data.start_date', '2026-11-09');
        $this->assertNotNull($this->show('2026-11-10')->json('data.confirmed_at'));
    }

    public function test_前の週の最終日の夜から続く睡眠を週の最初の日に数える(): void
    {
        $user = $this->signIn();
        $this->seg($user, '2026-11-15', 1380, 1440, '睡眠', true); // 前の週の最終日（日曜）23:00〜24:00
        $this->seg($user, '2026-11-16', 0, 390, '睡眠', true);     // 当朝 0:00〜6:30

        $this->show('2026-11-16')->assertOk()
            ->assertJsonPath('data.days.0.sleep_hours', 7.5)
            ->assertJsonCount(1, 'data.days.0.segments'); // 前日の区間そのものは、この週には出さない
    }

    public function test_週の最終日の夜の睡眠は翌週に数え_その日には含めない(): void
    {
        $user = $this->signIn();
        $this->seg($user, '2026-11-09', 0, 360, '睡眠', true);
        $this->seg($user, '2026-11-15', 1320, 1440, '睡眠', true);
        $this->seg($user, '2026-11-16', 0, 360, '睡眠', true);

        $last = $this->show('2026-11-09')->json('data.days.6');

        $this->assertSame('2026-11-15', $last['date']);
        $this->assertSame(0, $last['sleep_hours']);
        $this->assertEquals(8.0, $this->show('2026-11-16')->json('data.days.0.sleep_hours'));
    }

    public function test_丸1日が睡眠の日は24時間を超える(): void
    {
        $user = $this->signIn();
        $this->seg($user, '2026-11-02', 1320, 1440, '睡眠', true);
        $this->seg($user, '2026-11-03', 0, 1440, '睡眠', true);
        $this->seg($user, '2026-11-04', 0, 360, '睡眠', true);

        $days = $this->show('2026-11-02')->json('data.days');

        $this->assertSame(0, $days[0]['sleep_hours']);
        $this->assertEquals(26.0, $days[1]['sleep_hours']);
        $this->assertEquals(6.0, $days[2]['sleep_hours']);
    }

    public function test_開始曜日を切り替える直前の週は日数が短い(): void
    {
        $user = $this->signIn();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-18']);

        $before = $this->show('2026-11-16')->assertOk();

        $this->assertSame('2026-11-17', $before->json('data.end_date'));
        $this->assertCount(2, $before->json('data.days'));

        // 切り替え日が来て、新しい週になれば、新しい開始曜日で表示できる（今日を含む週の最終日が上限）
        $this->today('2026-11-19 09:00:00');
        $this->assertSame(3, $this->show('2026-11-19')->json('data.week_start_day'));
    }

    public function test_今週より先の週は422(): void
    {
        $this->signIn();

        $this->show('2026-11-22')->assertOk();
        $this->show('2026-11-23')->assertUnprocessable()
            ->assertJsonPath('errors.date.0', 'この日付はまだ表示できません。今週までの日付を指定してください。');
    }

    public function test_今日は日本時間で決まる(): void
    {
        $this->signIn();
        // UTC では日曜（11/22）の16:00 だが、日本時間では月曜（11/23）。新しい週が表示できる
        Carbon::setTestNow(Carbon::parse('2026-11-22 16:00:00', 'UTC'));

        $this->show('2026-11-23')->assertOk();
        $this->show('2026-11-30')->assertUnprocessable();
    }

    public function test_2000年1月1日より前は422_2000年1月1日は可(): void
    {
        $this->signIn();

        $this->show('1999-12-31')->assertUnprocessable()->assertJsonPath('errors.date.0', '日付は2000-01-01以降を指定してください。');
        $this->show('2000-01-01')->assertOk()->assertJsonPath('data.start_date', '2000-01-01');
    }

    public function test_不正な日付は422(): void
    {
        $this->signIn();

        foreach (['2026-02-30', '2026-13-01', 'abc', '2026-1-5', '20261116'] as $bad) {
            $this->show($bad)->assertUnprocessable()->assertJsonValidationErrors(['date']);
        }
    }

    public function test_未ログインは401(): void
    {
        $this->show('2026-11-16')->assertUnauthorized();
    }

    public function test_他の利用者のデータは返らない(): void
    {
        $other = User::factory()->create();
        $this->seg($other, '2026-11-16', 540, 570, '他人の診察');
        DailySummary::factory()->create(['user_id' => $other->id, 'record_date' => '2026-11-16', 'diary' => '他人の日記']);
        Week::factory()->confirmed()->create(['user_id' => $other->id, 'start_date' => '2026-11-16']);
        $this->signIn();

        $json = $this->show('2026-11-16')->assertOk()->json('data');

        $this->assertSame([], $json['days'][0]['segments']);
        $this->assertNull($json['days'][0]['summary']);
        $this->assertFalse($json['is_confirmed']);
    }

    public function test_クエリ数は少ない(): void
    {
        $user = $this->signIn();
        foreach (range(16, 22) as $d) {
            $this->seg($user, "2026-11-{$d}", 540, 570);
            DailySummary::factory()->create(['user_id' => $user->id, 'record_date' => "2026-11-{$d}"]);
        }
        DB::enableQueryLog();

        $this->show('2026-11-16')->assertOk();

        // 日付の検査（履歴）・履歴・weeks・daily_summaries・activity_segments の5つ
        $this->assertLessThanOrEqual(5, count(DB::getQueryLog()));
    }
}
