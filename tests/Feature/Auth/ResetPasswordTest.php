<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\UseCases\User\ResetPasswordAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】A-07 パスワード再設定（メールなしの本人確認つき）の Feature テスト。
 * 設計: docs/design/F-02_ログイン・ログアウト.md の「パスワードの再設定」。
 * 不一致・存在しないメールが同じ応答であること、1 分 5 回の回数制限（メールごと・IP ごと）、
 * ログイン済みの 403、ロックの解除（IP をまたぐ）などの異常系を重視する。
 */
class ResetPasswordTest extends TestCase
{
    use RefreshDatabase;

    private const MISMATCH = '入力内容が一致しません。';

    protected function setUp(): void
    {
        parent::setUp();

        RateLimiter::clear('ip:10.0.0.1');
        User::factory()->create(['email' => 'taro@example.com', 'name' => '山田 太郎', 'password' => 'password123']);
    }

    /**
     * @param  array<string, mixed>  $override
     */
    private function reset(array $override = [], string $ip = '10.0.0.1'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())
            ->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/v1/password/reset', array_merge([
                'email' => 'taro@example.com',
                'name' => '山田 太郎',
                'password' => 'new-password-1',
                'password_confirmation' => 'new-password-1',
            ], $override));
    }

    private function login(string $password, string $ip = '10.0.0.1'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())
            ->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/v1/login', ['email' => 'taro@example.com', 'password' => $password]);
    }

    public function test_メールとユーザー名が一致すればパスワードを再設定できる(): void
    {
        $this->reset()->assertNoContent();

        $this->assertTrue(Hash::check('new-password-1', User::where('email', 'taro@example.com')->firstOrFail()->password));
        $this->login('new-password-1')->assertOk();
    }

    public function test_再設定のあと古いパスワードではログインできない(): void
    {
        $this->reset()->assertNoContent();

        $this->login('password123')->assertStatus(422);
    }

    public function test_ユーザー名が違うと更新されず共通の文言になる(): void
    {
        $this->reset(['name' => '別の人'])
            ->assertStatus(422)
            ->assertJsonPath('errors.email.0', self::MISMATCH);

        $this->assertTrue(Hash::check('password123', User::where('email', 'taro@example.com')->firstOrFail()->password));
    }

    public function test_存在しないメールでも一致しないときと同じ応答になる(): void
    {
        $mismatch = $this->reset(['name' => '別の人']);
        $missing = $this->reset(['email' => 'nobody@example.com']);

        $missing->assertStatus(422)->assertJsonPath('errors.email.0', self::MISMATCH);
        $this->assertSame($mismatch->status(), $missing->status());
        $this->assertSame($mismatch->json(), $missing->json());
    }

    public function test_メールの大文字小文字と前後の空白は無視して照合する(): void
    {
        $this->reset(['email' => '  TARO@Example.com ', 'name' => ' 山田 太郎 '])->assertNoContent();
    }

    public function test_ユーザー名は完全に一致しなければならない(): void
    {
        $this->reset(['name' => '山田太郎'])->assertStatus(422)->assertJsonPath('errors.email.0', self::MISMATCH);
    }

    public function test_ユーザー名が一致しないときはユーザー名欄にもエラーが付く(): void
    {
        User::factory()->create(['email' => 'test2@example.com', 'name' => 'test user']);

        $this->reset(['email' => 'test2@example.com', 'name' => 'Test User'])
            ->assertStatus(422)
            ->assertJsonPath('errors.name.0', ResetPasswordAction::NAME_MISMATCH_MESSAGE);
    }

    public function test_存在しないメールでもユーザー名欄に同じエラーが付く(): void
    {
        $this->reset(['email' => 'nobody@example.com'])
            ->assertStatus(422)
            ->assertJsonPath('errors.name.0', ResetPasswordAction::NAME_MISMATCH_MESSAGE);
    }

    public function test_新しいパスワードが短いと検証エラーになり更新されない(): void
    {
        $this->reset(['password' => 'short', 'password_confirmation' => 'short'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['password']);

        $this->assertTrue(Hash::check('password123', User::where('email', 'taro@example.com')->firstOrFail()->password));
    }

    public function test_確認用が一致しないと検証エラーになる(): void
    {
        $this->reset(['password_confirmation' => 'different-1'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['password_confirmation']);
    }

    public function test_必須項目が空だと検証エラーになる(): void
    {
        $this->reset(['email' => '', 'name' => '', 'password' => '', 'password_confirmation' => ''])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'name', 'password', 'password_confirmation']);
    }

    public function test_ログイン済みは403になる(): void
    {
        $this->actingAs(User::where('email', 'taro@example.com')->firstOrFail(), 'web');

        $this->reset()->assertForbidden();
    }

    public function test_同じ_i_pからの6回目は429になる(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->reset(['email' => "nobody{$i}@example.com"])->assertStatus(422);
        }

        $this->reset(['email' => 'nobody6@example.com'])->assertStatus(429);
    }

    public function test_同じメールには別の_i_pからでも6回目は429になる(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->reset(['name' => "違う人{$i}"], "10.0.1.{$i}")->assertStatus(422);
        }

        $this->reset(['name' => '山田 太郎'], '10.0.2.1')->assertStatus(429);

        $this->assertTrue(Hash::check('password123', User::where('email', 'taro@example.com')->firstOrFail()->password));
    }

    public function test_再設定するとログインのロックがほかの_i_pの分も解除される(): void
    {
        // 2 つの IP から 5 回ずつ失敗させて、どちらもロックされた状態にする
        foreach (['10.0.0.1', '10.0.0.2'] as $ip) {
            for ($i = 0; $i < 5; $i++) {
                $this->login('wrong-password', $ip);
            }
            $this->login('password123', $ip)->assertStatus(429);
        }

        $this->reset(['email' => 'taro@example.com'], '10.0.9.9')->assertNoContent();

        $this->login('new-password-1', '10.0.0.1')->assertOk();
        $this->post('/api/v1/logout', [], $this->spaHeaders());
        $this->login('new-password-1', '10.0.0.2')->assertOk();
    }

    public function test_再設定のあとの失敗回数は数え直しになる(): void
    {
        for ($i = 0; $i < 4; $i++) {
            $this->login('wrong-password');
        }

        $this->reset()->assertNoContent();

        // 再設定の前の 4 回は持ち越さない。新しい世代で 4 回失敗しても、まだロックされず 422
        for ($i = 0; $i < 4; $i++) {
            $this->login('wrong-password')->assertStatus(422);
        }
        $this->login('new-password-1')->assertOk();
    }

    public function test_再設定の成功では自動ログインしない(): void
    {
        $this->reset()->assertNoContent();

        $this->assertGuest('web');
    }

    protected function tearDown(): void
    {
        Cache::flush();

        parent::tearDown();
    }
}
