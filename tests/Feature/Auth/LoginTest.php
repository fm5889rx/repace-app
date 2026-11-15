<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\UseCases\User\LoginAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】A-02 ログインの Feature テスト（docs/design/F-02_ログイン・ログアウト.md の 6）。
 * 認証失敗の共通文言、5回失敗の24時間ロック（メール+IP 単位）、ログイン済みの 403 などの異常系を重視する。
 */
class LoginTest extends TestCase
{
    use RefreshDatabase;

    private const MESSAGE = 'メールアドレスまたはパスワードが正しくありません。';

    protected function setUp(): void
    {
        parent::setUp();

        User::factory()->create(['email' => 'taro@example.com', 'password' => 'password123']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function login(array $body, string $ip = '10.0.0.1'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())
            ->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/v1/login', $body);
    }

    private function wrong(string $email = 'taro@example.com', string $ip = '10.0.0.1'): TestResponse
    {
        return $this->login(['email' => $email, 'password' => 'wrong-password'], $ip);
    }

    public function test_正しいメールとパスワードでログインできる(): void
    {
        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])
            ->assertOk()
            ->assertJsonPath('data.email', 'taro@example.com')
            ->assertJsonPath('data.has_premium_access', false)
            ->assertJsonMissingPath('data.password');
        $this->assertAuthenticated('web');
    }

    public function test_メールは大文字や前後の空白があってもログインできる(): void
    {
        $this->login(['email' => '  TARO@Example.com ', 'password' => 'password123'])->assertOk();
    }

    public function test_パスワードの誤りと存在しないメールは同じ文言の422(): void
    {
        $wrongPassword = $this->wrong();
        $unknownEmail = $this->wrong('nobody@example.com', '10.0.0.9');

        $wrongPassword->assertUnprocessable()->assertJsonPath('errors.email.0', self::MESSAGE);
        $unknownEmail->assertUnprocessable()->assertJsonPath('errors.email.0', self::MESSAGE);
        $this->assertSame($wrongPassword->json('message'), $unknownEmail->json('message'));
        $this->assertGuest('web');
    }

    public function test_項目が空だと必須エラーになる(): void
    {
        $this->login([])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'メールアドレスは必須項目です。')
            ->assertJsonPath('errors.password.0', 'パスワードは必須項目です。');
    }

    public function test_項目が配列など想定外の型でも500にならない(): void
    {
        $this->login(['email' => ['x'], 'password' => ['y']])->assertUnprocessable();
    }

    public function test_4回目までの失敗は422で5回目の失敗で429のロックになる(): void
    {
        for ($i = 1; $i <= 4; $i++) {
            $this->wrong()->assertUnprocessable();
        }

        $this->wrong()->assertStatus(429)->assertJsonPath(
            'message',
            'ログインに5回失敗したため、24時間ログインできません。時間をおいてからやり直してください。',
        );
    }

    public function test_ロック中は正しいパスワードでも429(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->wrong();
        }

        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertStatus(429);
        $this->assertGuest('web');
    }

    public function test_ロックは同じメールと同じ_i_pの組だけに効く(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->wrong();
        }

        // 別の IP からは、同じメールでもログインできる
        $this->login(['email' => 'taro@example.com', 'password' => 'password123'], '10.0.0.2')->assertOk();
    }

    public function test_別のメールはロックされない(): void
    {
        User::factory()->create(['email' => 'hanako@example.com', 'password' => 'password123']);
        for ($i = 1; $i <= 5; $i++) {
            $this->wrong();
        }

        $this->login(['email' => 'hanako@example.com', 'password' => 'password123'])->assertOk();
    }

    public function test_大文字小文字を変えても失敗回数は同じメールとして数えロックを回避できない(): void
    {
        $this->wrong('Taro@Example.com')->assertUnprocessable();
        $this->wrong('TARO@EXAMPLE.COM')->assertUnprocessable();
        $this->wrong('taro@example.com')->assertUnprocessable();
        $this->wrong(' taro@EXAMPLE.com ')->assertUnprocessable();

        $this->wrong('tArO@example.com')->assertStatus(429);
        $this->login(['email' => 'TARO@example.com', 'password' => 'password123'])->assertStatus(429);
    }

    public function test_actionを直接呼んでも大文字のメールで認証できる(): void
    {
        $user = app(LoginAction::class)->execute('  TARO@Example.COM ', 'password123', '10.0.0.1');

        $this->assertSame('taro@example.com', $user->email);
    }

    public function test_存在しないメールも同じ回数でロックされる(): void
    {
        for ($i = 1; $i <= 4; $i++) {
            $this->wrong('nobody@example.com')->assertUnprocessable();
        }

        $this->wrong('nobody@example.com')->assertStatus(429);
    }

    public function test_成功すると失敗の回数がリセットされる(): void
    {
        for ($i = 1; $i <= 3; $i++) {
            $this->wrong()->assertUnprocessable();
        }
        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertOk();
        auth('web')->logout();

        // リセットされているので、さらに4回失敗してもロックされない
        for ($i = 1; $i <= 4; $i++) {
            $this->wrong()->assertUnprocessable();
        }
    }

    public function test_24時間たつとロックが解けて再びログインできる(): void
    {
        Carbon::setTestNow('2026-11-16 10:00:00');
        for ($i = 1; $i <= 5; $i++) {
            $this->wrong();
        }

        Carbon::setTestNow('2026-11-17 09:59:00');
        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertStatus(429);

        Carbon::setTestNow('2026-11-17 10:00:01');
        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertOk();
    }

    public function test_ログイン済みでログインを呼ぶと403(): void
    {
        $this->actingAs(User::firstOrFail(), 'web');

        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertForbidden();
    }

    public function test_csr_fトークンがないログインは419で拒否される(): void
    {
        $this->app['env'] = 'production';

        $this->login(['email' => 'taro@example.com', 'password' => 'password123'])->assertStatus(419);
        $this->assertGuest('web');
    }
}
