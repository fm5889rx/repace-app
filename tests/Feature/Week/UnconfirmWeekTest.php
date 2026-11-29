<?php

declare(strict_types=1);

namespace Tests\Feature\Week;

use App\Models\ActivitySegment;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-10 週の確定の解除の Feature テスト。docs/design/F-11_週の確定.md の 3・4。
 * 解除すると書き込めるようになること、目標・所感が残ること、確定していない週は 409、
 * 開始曜日の変更履歴との整合性が崩れる週（移行週）は 422、未ログイン 401、他人の週に影響しないことを確かめる。
 */
class UnconfirmWeekTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today('2026-11-23 10:00:00'); // 2026-11-23（月）。先週は 11/16〜11/22（終了済み）
        $this->user = $this->signIn();
    }

    private function confirm(string $start): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson("/api/v1/weeks/{$start}/confirm", ['weekly_goal' => '朝7時に起きる', 'weekly_reflection' => '早起きは3日できた。']);
    }

    private function unconfirm(string $start): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson("/api/v1/weeks/{$start}/unconfirm");
    }

    /**
     * @param  array<int, array<string, mixed>>  $segments
     */
    private function saveDay(string $date, array $segments = []): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->putJson("/api/v1/days/{$date}/activities", ['segments' => $segments]);
    }

    public function test_確定を解除すると未確定に戻り_目標と所感は残る(): void
    {
        $this->confirm('2026-11-16')->assertOk();

        $this->unconfirm('2026-11-16')->assertOk()
            ->assertJsonPath('data.start_date', '2026-11-16')
            ->assertJsonPath('data.is_confirmed', false)
            ->assertJsonPath('data.confirmed_at', null)
            ->assertJsonPath('data.weekly_goal', '朝7時に起きる')
            ->assertJsonPath('data.weekly_reflection', '早起きは3日できた。');

        $week = Week::firstOrFail();
        $this->assertFalse($week->is_confirmed);
        $this->assertNull($week->confirmed_at);
        $this->assertSame('早起きは3日できた。', $week->weekly_reflection);
    }

    public function test_解除すると_確定中は409だった書き込みができるようになる(): void
    {
        $h = $this->spaHeaders();
        $this->confirm('2026-11-16')->assertOk();
        $this->saveDay('2026-11-18', [['start' => '09:00', 'end' => '10:00', 'content' => '散歩']])->assertStatus(409);

        $this->unconfirm('2026-11-16')->assertOk();

        $this->saveDay('2026-11-18', [['start' => '09:00', 'end' => '10:00', 'content' => '散歩']])->assertOk();
        $this->withHeaders($h)->patchJson('/api/v1/days/2026-11-18/summary', ['lunch' => 'うどん'])->assertOk();
        $this->withHeaders($h)->putJson('/api/v1/weeks/2026-11-16/notes', ['weekly_goal' => '変えた目標', 'weekly_reflection' => '変えた所感'])->assertOk();
        $this->assertSame(1, ActivitySegment::count());
    }

    public function test_解除した週は_所感が残っているので_もう一度確定できる(): void
    {
        $this->confirm('2026-11-16')->assertOk();
        $this->unconfirm('2026-11-16')->assertOk();

        $this->confirm('2026-11-16')->assertOk()->assertJsonPath('data.is_confirmed', true);
        $this->assertTrue(Week::firstOrFail()->is_confirmed);
    }

    public function test_確定していない週の解除は409で何も変わらない(): void
    {
        Week::factory()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-16', 'weekly_goal' => '残す目標']);

        $this->unconfirm('2026-11-16')->assertStatus(409)->assertJsonPath('message', 'この週はまだ完成していません。');

        $this->assertSame('残す目標', Week::firstOrFail()->weekly_goal);
    }

    public function test_行がない週の解除も409で_行を増やさない(): void
    {
        $this->unconfirm('2026-11-09')->assertStatus(409);
        $this->unconfirm('2026-11-16')->assertStatus(409);
    }

    public function test_解除を2回続けると2回目は409(): void
    {
        $this->confirm('2026-11-16')->assertOk();
        $this->unconfirm('2026-11-16')->assertOk();

        $this->unconfirm('2026-11-16')->assertStatus(409);
        $this->assertFalse(Week::firstOrFail()->is_confirmed);
    }

    public function test_次の週から開始曜日が切り替わる移行週は解除できず422(): void
    {
        // 月曜始まり → 11/21（土）から土曜始まり。11/16 の週は 11/16〜11/20 の短い週になる
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 6, 'effective_from' => '2026-11-21']);
        $this->confirm('2026-11-16')->assertOk();

        $this->unconfirm('2026-11-16')->assertStatus(422)
            ->assertJsonPath('code', 'week_unconfirm_blocked')
            ->assertJsonPath('message', '週の開始曜日の変更履歴があるため、この週の確定は解除できません。')
            ->assertJsonPath('errors.start_date.0', '週の開始曜日の変更履歴があるため、この週の確定は解除できません。');

        $this->assertTrue(Week::firstOrFail()->is_confirmed);
        $this->saveDay('2026-11-18')->assertStatus(409); // 確定のまま
    }

    public function test_7日そろった週でも_直後に切り替え日があれば解除できず422(): void
    {
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 0, 'effective_from' => '2026-11-23']);
        $this->confirm('2026-11-16')->assertOk();

        $this->unconfirm('2026-11-16')->assertStatus(422)->assertJsonPath('code', 'week_unconfirm_blocked');
        $this->assertTrue(Week::firstOrFail()->is_confirmed);
    }

    public function test_変更履歴があっても_移行週でない週は解除できる(): void
    {
        // 11/21（土）から土曜始まり。11/9〜11/15 の週は、切り替えの前の前の週で、境界に関わらない
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 6, 'effective_from' => '2026-11-21']);
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);

        $this->unconfirm('2026-11-09')->assertOk()->assertJsonPath('data.is_confirmed', false);
    }

    public function test_切り替え日以降の週は_履歴があっても解除できる(): void
    {
        $this->today('2026-12-07 10:00:00');
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 6, 'effective_from' => '2026-11-21']);
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-21']);

        $this->unconfirm('2026-11-21')->assertOk();
    }

    public function test_週の開始日でない日付_不正な形式_範囲外は422(): void
    {
        $this->confirm('2026-11-16')->assertOk();

        foreach (['2026-11-18', '2026-02-30', 'abc', '1999-12-30'] as $bad) {
            $this->unconfirm($bad)->assertStatus(422);
        }
        $this->assertTrue(Week::firstOrFail()->is_confirmed);
    }

    public function test_未ログインは401(): void
    {
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-16']);
        auth('web')->logout();

        $this->unconfirm('2026-11-16')->assertUnauthorized();
        $this->assertTrue(Week::firstOrFail()->is_confirmed);
    }

    public function test_他の利用者の確定済みの週は解除されず_影響もしない(): void
    {
        $other = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $other->id]);
        Week::factory()->confirmed()->create(['user_id' => $other->id, 'start_date' => '2026-11-16']);

        // 自分の同じ週は確定していないので 409。他人の週は変わらない（404 でなく 409 でも、存在は漏れない）
        $this->unconfirm('2026-11-16')->assertStatus(409);

        $this->assertTrue(Week::where('user_id', $other->id)->firstOrFail()->is_confirmed);
    }

    public function test_自分の週を解除しても他の利用者の週は確定のまま(): void
    {
        $other = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $other->id]);
        Week::factory()->confirmed()->create(['user_id' => $other->id, 'start_date' => '2026-11-16']);
        $this->confirm('2026-11-16')->assertOk();

        $this->unconfirm('2026-11-16')->assertOk();

        $this->assertTrue(Week::where('user_id', $other->id)->firstOrFail()->is_confirmed);
        $this->assertFalse(Week::where('user_id', $this->user->id)->firstOrFail()->is_confirmed);
    }

    public function test_確定と解除を繰り返しても_状態が食い違わない(): void
    {
        foreach (range(1, 3) as $_) {
            $this->confirm('2026-11-16')->assertOk();
            $this->assertTrue(Week::firstOrFail()->is_confirmed);
            $this->unconfirm('2026-11-16')->assertOk();
            $this->assertFalse(Week::firstOrFail()->is_confirmed);
        }
        $this->assertSame(1, Week::count());
    }
}
