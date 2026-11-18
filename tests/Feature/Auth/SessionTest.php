<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * 【新規作成】A-03 ログアウト・A-04 ユーザー情報・H-01 ヘルスチェックと、認証の保護（未ログインは 401）の Feature テスト。
 */
class SessionTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    public function test_ログアウトすると204になり未ログインに戻る(): void
    {
        $this->actingAs(User::factory()->create(), 'web');

        $this->withHeaders($this->spaHeaders())->postJson('/api/v1/logout')->assertNoContent();
        $this->assertGuest('web');
    }

    public function test_未ログインでログアウトを呼ぶと401(): void
    {
        $this->withHeaders($this->spaHeaders())->postJson('/api/v1/logout')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'ログインしていません。');
    }

    public function test_ユーザー情報にidと名前とメールとプレミアムと診察メモが含まれる(): void
    {
        $this->today(); // 2026-11-16（月）。今週は未確定なので、選べる最初の日は今週の開始日
        $user = User::factory()->create(['name' => '山田太郎', 'email' => 'taro@example.com']);
        $user->forceFill(['doctor_memo' => '夜の睡眠について相談する'])->save();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 1, 'effective_from' => '2000-01-01']);
        $this->actingAs($user, 'web');

        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')
            ->assertOk()
            ->assertExactJson(['data' => [
                'id' => $user->id,
                'name' => '山田太郎',
                'email' => 'taro@example.com',
                'week_start_day' => 1,
                'has_premium_access' => false,
                'doctor_memo' => '夜の睡眠について相談する',
                'week_start_selectable_from' => '2026-11-16',
            ]]);
    }

    public function test_ユーザー情報の週開始曜日は今日に有効な履歴の行になる(): void
    {
        Carbon::setTestNow('2026-11-16 12:00:00');
        $user = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 1, 'effective_from' => '2000-01-01']);
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-16']);
        WeekStartSetting::factory()->create(['user_id' => $user->id, 'week_start_day' => 5, 'effective_from' => '2026-11-17']);
        $this->actingAs($user, 'web');

        // 今日（11/16）に有効なのは、11/16 の行（水曜）。明日の予約の行（金曜）は、まだ効かない
        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->assertJsonPath('data.week_start_day', 3);
    }

    public function test_他の利用者の情報は返らない(): void
    {
        User::factory()->create(['email' => 'other@example.com']);
        $me = User::factory()->create(['email' => 'me@example.com']);
        $this->actingAs($me, 'web');

        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')
            ->assertOk()->assertJsonPath('data.email', 'me@example.com');
    }

    public function test_未ログインでユーザー情報を呼ぶと401(): void
    {
        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'ログインしていません。');
    }

    public function test_保護された_ap_iはすべて未ログインで401になる(): void
    {
        $checked = 0;
        foreach (Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/v1/')) {
                continue;
            }
            if (! in_array('auth:sanctum', $route->gatherMiddleware(), true)) {
                continue;
            }

            $uri = preg_replace('/\{[^}]+\}/', '1', $route->uri());
            $method = strtolower($route->methods()[0]);
            $this->withHeaders($this->spaHeaders())->json($method, '/'.$uri)->assertUnauthorized();
            $checked++;
        }

        // 保護された API は 17 本。数え漏れで、検査が空振りしないようにする
        $this->assertGreaterThanOrEqual(17, $checked);
    }

    public function test_ヘルスチェックは認証なしで200を返し_d_bに触れない(): void
    {
        DB::enableQueryLog();

        $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['status' => 'ok']);

        $this->assertSame([], DB::getQueryLog());
    }
}
