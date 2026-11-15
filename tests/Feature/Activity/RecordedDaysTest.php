<?php

declare(strict_types=1);

namespace Tests\Feature\Activity;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-08 行動がある日の一覧（F-13 のコピー元のカレンダー）の Feature テスト。
 * docs/design/F-13_他の日から行動をコピー.md の 3・5。
 */
class RecordedDaysTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today(); // 2026-11-16（月）。今週は 11/16〜11/22
        $this->user = $this->signIn();
    }

    private function days(string $month): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->getJson("/api/v1/activity-days?month={$month}");
    }

    private function seg(string $date, int $start = 540, ?User $user = null): void
    {
        ActivitySegment::factory()->create(['user_id' => ($user ?? $this->user)->id, 'record_date' => $date, 'start_minute' => $start, 'end_minute' => $start + 30]);
    }

    public function test_その月の行動がある日が重複なく昇順で返る(): void
    {
        $this->seg('2026-11-10');
        $this->seg('2026-11-02');
        $this->seg('2026-11-02', 600); // 同じ日に複数の区間があっても1回
        $this->seg('2026-11-02', 700);

        $this->days('2026-11')->assertOk()
            ->assertExactJson(['data' => ['month' => '2026-11', 'dates' => ['2026-11-02', '2026-11-10']]]);
    }

    public function test_月の境界の日を含み_他の月は含まない(): void
    {
        $this->seg('2026-10-31');
        $this->seg('2026-11-01');
        $this->seg('2026-11-30');
        $this->seg('2026-12-01');

        $this->days('2026-11')->assertOk()->assertJsonPath('data.dates', ['2026-11-01', '2026-11-30']);
    }

    public function test_区間がない日やサマリーだけの日は含まれない(): void
    {
        DailySummary::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-05']);

        $this->days('2026-11')->assertOk()->assertJsonPath('data.dates', []);
    }

    public function test_他の利用者の日は含まれない(): void
    {
        $this->seg('2026-11-03', 540, User::factory()->create());

        $this->days('2026-11')->assertOk()->assertJsonPath('data.dates', []);
    }

    public function test_今週を含む月までと2000年1月からが範囲(): void
    {
        $this->days('2026-11')->assertOk();
        $this->days('2000-01')->assertOk();
        $this->days('2026-12')->assertUnprocessable()->assertJsonValidationErrors(['month']);
        $this->days('1999-12')->assertUnprocessable()->assertJsonValidationErrors(['month']);
    }

    public function test_今週の最終日が来月にかかるときは来月も指定できる(): void
    {
        $this->today('2026-11-30 10:00:00'); // 今週は 11/30〜12/6

        $this->days('2026-12')->assertOk();
        $this->days('2027-01')->assertUnprocessable();
    }

    public function test_月の指定が不正だと422(): void
    {
        foreach (['', 'abc', '2026-13', '2026-1', '202611', '2026-11-01'] as $bad) {
            $this->days($bad)->assertUnprocessable()->assertJsonValidationErrors(['month']);
        }
        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-days')->assertUnprocessable();
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->days('2026-11')->assertUnauthorized();
    }
}
