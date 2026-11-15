<?php

declare(strict_types=1);

namespace Tests\Feature\Week;

use App\Models\ActivitySegment;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-04 週の目標・所感の保存と R-07 週の確定の Feature テスト。
 * docs/design/F-10・F-11、tables/weeks.md。週の最終日以降でないと確定できない 422、二重の確定の 409、
 * 確定後の書き込みの 409（R-02・R-03・R-04・R-06）、他人の週の分離などの異常系を重視する。
 */
class NotesAndConfirmTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today('2026-11-23 10:00:00'); // 2026-11-23（月）。先週は 11/16〜11/22（終了済み）
        $this->user = $this->signIn();
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function notes(string $start, array $body): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->putJson("/api/v1/weeks/{$start}/notes", $body);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function confirm(string $start, array $body = ['weekly_reflection' => '早起きは3日できた。']): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson("/api/v1/weeks/{$start}/confirm", $body);
    }

    // ---- R-04 ----

    public function test_目標と所感を保存して返す(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => '朝7時に起きる', 'weekly_reflection' => null])
            ->assertOk()
            ->assertExactJson(['data' => ['start_date' => '2026-11-16', 'weekly_goal' => '朝7時に起きる', 'weekly_reflection' => null]]);

        $w = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-18')->json('data');
        $this->assertSame('朝7時に起きる', $w['weekly_goal']);
        $this->assertFalse($w['is_confirmed']);
    }

    public function test_2項目をこの内容で置き換える_空は_null(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => '目標', 'weekly_reflection' => '所感'])->assertOk();

        $this->notes('2026-11-16', ['weekly_goal' => '', 'weekly_reflection' => '  新しい所感 '])->assertOk()
            ->assertJsonPath('data.weekly_goal', null)->assertJsonPath('data.weekly_reflection', '新しい所感');
        $this->assertSame(1, Week::count());
    }

    public function test_今週の開始日にも保存できる(): void
    {
        $this->notes('2026-11-23', ['weekly_goal' => '今週', 'weekly_reflection' => null])->assertOk();
    }

    public function test_目標は40文字まで可で41文字は422_所感は250文字まで可で251文字は422(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => str_repeat('あ', 40), 'weekly_reflection' => str_repeat('い', 250)])->assertOk();

        $this->notes('2026-11-16', ['weekly_goal' => str_repeat('あ', 41), 'weekly_reflection' => null])->assertUnprocessable()->assertJsonValidationErrors(['weekly_goal']);
        $this->notes('2026-11-16', ['weekly_goal' => null, 'weekly_reflection' => str_repeat('い', 251)])->assertUnprocessable()->assertJsonValidationErrors(['weekly_reflection']);
        $this->assertSame(str_repeat('あ', 40), Week::firstOrFail()->weekly_goal);
    }

    public function test_項目の欠落と型の誤りは422(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => 'x'])->assertUnprocessable()->assertJsonValidationErrors(['weekly_reflection']);
        $this->notes('2026-11-16', [])->assertUnprocessable();
        $this->notes('2026-11-16', ['weekly_goal' => ['x'], 'weekly_reflection' => 5])->assertUnprocessable();
    }

    public function test_週の開始日でない日付_今週より先_範囲外_不正は422(): void
    {
        $body = ['weekly_goal' => 'x', 'weekly_reflection' => null];

        $this->notes('2026-11-18', $body)->assertUnprocessable()->assertJsonPath('errors.start_date.0', '指定した日付は、週の開始日ではありません。');
        $this->notes('2026-11-30', $body)->assertUnprocessable()
            ->assertJsonPath('errors.start_date.0', 'この週はまだ入力できません。今週までの週を指定してください。');
        $this->notes('1999-12-27', $body)->assertUnprocessable();
        $this->notes('2026-02-30', $body)->assertUnprocessable();
        $this->notes('abc', $body)->assertUnprocessable();
        $this->assertSame(0, Week::count());
    }

    public function test_確定済みの週の目標と所感は変えられず409(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => '目標', 'weekly_reflection' => '所感'])->assertOk();
        $this->confirm('2026-11-16', ['weekly_reflection' => '確定した所感'])->assertOk();

        $this->notes('2026-11-16', ['weekly_goal' => '変更', 'weekly_reflection' => '変更'])->assertStatus(409);

        $this->assertSame('目標', Week::firstOrFail()->weekly_goal);
        $this->assertSame('確定した所感', Week::firstOrFail()->weekly_reflection);
    }

    public function test_開始曜日が違う利用者は_その週の開始日で保存する(): void
    {
        $user = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 0]); // 日曜始まり
        $this->signIn($user);

        $this->notes('2026-11-22', ['weekly_goal' => '日曜始まり', 'weekly_reflection' => null])->assertOk();
        $this->notes('2026-11-16', ['weekly_goal' => 'x', 'weekly_reflection' => null])->assertUnprocessable();
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->notes('2026-11-16', ['weekly_goal' => null, 'weekly_reflection' => null])->assertUnauthorized();
        $this->confirm('2026-11-16')->assertUnauthorized();
    }

    // ---- R-07 ----

    public function test_所感を保存して週を確定する(): void
    {
        $this->confirm('2026-11-16', ['weekly_goal' => '朝7時に起きる', 'weekly_reflection' => '早起きは3日できた。来週は夜更かしを減らす。'])
            ->assertOk()
            ->assertJsonPath('data.start_date', '2026-11-16')
            ->assertJsonPath('data.weekly_goal', '朝7時に起きる')
            ->assertJsonPath('data.is_confirmed', true)
            ->assertJsonPath('data.confirmed_at', '2026-11-23T10:00:00+09:00');

        $w = Week::firstOrFail();
        $this->assertTrue($w->is_confirmed);
        $this->assertSame('2026-11-23 10:00:00', $w->confirmed_at->format('Y-m-d H:i:s'));
        $this->assertTrue($this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-16')->json('data.is_confirmed'));
    }

    public function test_目標を送らなければ保存済みの目標のまま(): void
    {
        $this->notes('2026-11-16', ['weekly_goal' => '保存済みの目標', 'weekly_reflection' => null])->assertOk();

        $this->confirm('2026-11-16', ['weekly_reflection' => '所感'])->assertOk()->assertJsonPath('data.weekly_goal', '保存済みの目標');
    }

    public function test_所感が空だと確定できず422(): void
    {
        foreach ([['weekly_reflection' => ''], ['weekly_reflection' => '   '], ['weekly_reflection' => null], []] as $body) {
            $this->confirm('2026-11-16', $body)->assertUnprocessable()->assertJsonValidationErrors(['weekly_reflection']);
        }
        $this->assertSame(0, Week::where('is_confirmed', true)->count());
    }

    public function test_所感は250文字まで可で251文字は422_目標は41文字で422(): void
    {
        $this->confirm('2026-11-16', ['weekly_reflection' => str_repeat('あ', 251)])->assertUnprocessable();
        $this->confirm('2026-11-16', ['weekly_goal' => str_repeat('あ', 41), 'weekly_reflection' => '所感'])->assertUnprocessable()->assertJsonValidationErrors(['weekly_goal']);
        $this->confirm('2026-11-16', ['weekly_reflection' => str_repeat('あ', 250)])->assertOk();
    }

    public function test_週の最終日より前は確定できず_最終日当日は確定できる(): void
    {
        $this->today('2026-11-22 23:00:00'); // 11/16〜11/22 の最終日の夜
        $this->confirm('2026-11-16')->assertOk();

        $this->today('2026-11-29 10:00:00'); // 11/23〜11/29 の最終日
        $this->confirm('2026-11-23')->assertOk();
    }

    public function test_週の途中と未来の週は422(): void
    {
        $this->today('2026-11-26 10:00:00'); // 11/23〜11/29 の途中

        $this->confirm('2026-11-23')->assertUnprocessable()
            ->assertJsonPath('errors.start_date.0', '週の最終日（11/29）から完成できます。');
        $this->confirm('2026-11-30')->assertUnprocessable(); // 未来の週
        $this->confirm('2026-11-25')->assertUnprocessable(); // 週の開始日でない
        $this->assertSame(0, Week::count());
    }

    public function test_最終日の判定は日本時間(): void
    {
        // UTC では 11/22（日）の 16:00 だが、日本時間では 11/23（月）。先週（11/16〜11/22）は終了している
        Carbon::setTestNow(Carbon::parse('2026-11-22 16:00:00', 'UTC'));

        $this->confirm('2026-11-16')->assertOk();
    }

    public function test_すでに確定済みの週を再度確定すると409で変わらない(): void
    {
        $this->confirm('2026-11-16', ['weekly_reflection' => '最初の所感'])->assertOk();
        $at = Week::firstOrFail()->confirmed_at;

        $this->confirm('2026-11-16', ['weekly_reflection' => '2回目の所感'])->assertStatus(409)
            ->assertJsonPath('message', 'この週はすでに完成しています。');

        $this->assertSame('最初の所感', Week::firstOrFail()->weekly_reflection);
        $this->assertEquals($at, Week::firstOrFail()->confirmed_at);
    }

    public function test_確定後は行動_サマリー_目標_日の削除がすべて409(): void
    {
        $this->confirm('2026-11-16')->assertOk();
        $h = $this->spaHeaders();

        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-18/activities', ['segments' => []])->assertStatus(409);
        $this->withHeaders($h)->patchJson('/api/v1/days/2026-11-18/summary', ['lunch' => 'x'])->assertStatus(409);
        $this->notes('2026-11-16', ['weekly_goal' => 'x', 'weekly_reflection' => 'x'])->assertStatus(409);
        $this->withHeaders($h)->deleteJson('/api/v1/days/2026-11-18')->assertStatus(409);
        // 次の週は、確定していないので書き込める
        $this->withHeaders($h)->patchJson('/api/v1/days/2026-11-24/summary', ['lunch' => 'x'])->assertOk();
    }

    public function test_次の週に入った後でも_確定前の週は編集できる(): void
    {
        $h = $this->spaHeaders();

        $this->withHeaders($h)->patchJson('/api/v1/days/2026-11-22/summary', ['lunch' => '最終日の昼'])->assertOk();
        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-22/activities', ['segments' => [['start' => '23:00', 'end' => '24:00', 'content' => '睡眠', 'is_sleep' => true]]])->assertOk();
    }

    public function test_旧週を確定すると旧週の最終日の夜は保存できないが新週の朝は保存できる(): void
    {
        $h = $this->spaHeaders();
        $this->confirm('2026-11-16')->assertOk();

        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-22/activities', ['segments' => [['start' => '23:00', 'end' => '24:00', 'content' => '睡眠', 'is_sleep' => true]]])->assertStatus(409);
        $this->assertSame(0, ActivitySegment::count());
        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-23/activities', ['segments' => [['start' => '00:00', 'end' => '06:00', 'content' => '睡眠', 'is_sleep' => true]]])->assertOk();
    }

    public function test_旧週の最終日の夜を入力してから確定すれば_新週の初日の睡眠に数えられる(): void
    {
        $h = $this->spaHeaders();
        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-22/activities', ['segments' => [['start' => '23:00', 'end' => '24:00', 'content' => '睡眠', 'is_sleep' => true]]])->assertOk();
        $this->confirm('2026-11-16')->assertOk();
        $this->withHeaders($h)->putJson('/api/v1/days/2026-11-23/activities', ['segments' => [['start' => '00:00', 'end' => '06:00', 'content' => '睡眠', 'is_sleep' => true]]])->assertOk();

        $days = $this->withHeaders($h)->getJson('/api/v1/weeks/2026-11-23')->json('data.days');

        $this->assertEquals(7.0, $days[0]['sleep_hours']);
        $this->assertEquals(0, $this->withHeaders($h)->getJson('/api/v1/weeks/2026-11-16')->json('data.days.6.sleep_hours'));
    }

    public function test_他の利用者の同じ週は確定されず_影響もしない(): void
    {
        $other = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $other->id]);
        Week::factory()->create(['user_id' => $other->id, 'start_date' => '2026-11-16', 'weekly_goal' => '他人の目標']);

        $this->confirm('2026-11-16')->assertOk();

        $theirs = Week::where('user_id', $other->id)->firstOrFail();
        $this->assertFalse($theirs->is_confirmed);
        $this->assertSame('他人の目標', $theirs->weekly_goal);
    }

    public function test_確定の取り消し_ap_iはない(): void
    {
        $this->confirm('2026-11-16')->assertOk();

        $this->withHeaders($this->spaHeaders())->deleteJson('/api/v1/weeks/2026-11-16/confirm')->assertStatus(405);
        $this->assertTrue(Week::firstOrFail()->is_confirmed);
    }
}
