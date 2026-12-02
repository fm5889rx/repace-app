<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Rules\PasswordPolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】パスワードの条件（Q-129。Ver.1.1.3）の Feature テスト。設計: docs/design/F-01_ユーザー登録.md の 2.1。
 * 登録（A-01）と再設定（A-07）が同じ条件を使うこと、条件を満たさないと保存されないこと、
 * ログイン（A-02）には条件をかけないこと（既存の利用者が今のパスワードでログインできる）を確かめる。異常系を重視する。
 */
class PasswordPolicyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        RateLimiter::clear('ip:10.0.0.1');
    }

    protected function tearDown(): void
    {
        Cache::flush();

        parent::tearDown();
    }

    private function register(string $password, string $email = 'taro1234@example.com', string $name = '山田 太郎'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson('/api/v1/register', [
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $password,
        ]);
    }

    private function reset(string $password, string $email = 'hanako1@example.com', string $name = '花子'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())
            ->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])
            ->postJson('/api/v1/password/reset', [
                'email' => $email,
                'name' => $name,
                'password' => $password,
                'password_confirmation' => $password,
            ]);
    }

    public function test_登録で英字だけのパスワードは422になり作られない(): void
    {
        $this->register('abcdefghij')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_COMPOSITION);

        $this->assertSame(0, User::count());
    }

    public function test_登録で数字だけのパスワードは422になる(): void
    {
        $this->register('1234567890')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_COMPOSITION);
    }

    public function test_登録で全角の英数字だけのパスワードは英字と数字に数えない(): void
    {
        $this->register('ＡＢＣＤ１２３４')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_COMPOSITION);
    }

    public function test_登録でよく使われるパスワードは大文字小文字を変えても422になる(): void
    {
        foreach (['password123', 'Password123', 'PASSWORD123', 'Passw0rd', 'qwerty123', '1q2w3e4r'] as $password) {
            $this->register($password)
                ->assertUnprocessable()
                ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_COMMON);
        }

        $this->assertSame(0, User::count());
    }

    public function test_登録でメールアドレスと同じパスワードは422になる(): void
    {
        $this->register('Taro1234@Example.com')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_PERSONAL);
    }

    public function test_登録でメールの_at_より前と同じパスワードは422になる(): void
    {
        $this->register('TARO1234')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_PERSONAL);
    }

    public function test_登録でユーザー名と同じパスワードは大文字小文字を区別せず422になる(): void
    {
        $this->register('TaroYamada1', 'other@example.com', 'taroyamada1')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_PERSONAL);
    }

    public function test_登録で短いパスワードは長さの文言が先に出る(): void
    {
        $this->register('Ab1')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', 'パスワードは8文字以上で入力してください。');
    }

    public function test_登録で条件を満たすパスワードは通る(): void
    {
        $this->register('Sunrise-2026a')->assertCreated();
        $this->assertSame(1, User::count());
    }

    public function test_登録で英字と数字を含む8文字ちょうどは通る(): void
    {
        $this->register('abcdefg1')->assertCreated();
    }

    public function test_再設定でも同じ条件で弾かれ更新されない(): void
    {
        User::factory()->create(['email' => 'hanako1@example.com', 'name' => '花子', 'password' => 'Old-pass-123']);

        $cases = [
            'abcdefghij' => PasswordPolicy::MESSAGE_COMPOSITION,
            'Password123' => PasswordPolicy::MESSAGE_COMMON,
            'Hanako1@Example.com' => PasswordPolicy::MESSAGE_PERSONAL,
        ];

        foreach ($cases as $password => $message) {
            $this->reset((string) $password)
                ->assertUnprocessable()
                ->assertJsonPath('errors.password.0', $message);
        }

        $this->assertTrue(Hash::check('Old-pass-123', User::where('email', 'hanako1@example.com')->firstOrFail()->password));
    }

    public function test_再設定でユーザー名と同じパスワードは422になる(): void
    {
        User::factory()->create(['email' => 'hanako1@example.com', 'name' => 'Hanako2026', 'password' => 'Old-pass-123']);

        $this->reset('hanako2026', 'hanako1@example.com', 'Hanako2026')
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', PasswordPolicy::MESSAGE_PERSONAL);
    }

    public function test_再設定で条件を満たす新しいパスワードに更新できる(): void
    {
        User::factory()->create(['email' => 'hanako1@example.com', 'name' => '花子', 'password' => 'Old-pass-123']);

        $this->reset('New-pass-2026')->assertNoContent();

        $this->assertTrue(Hash::check('New-pass-2026', User::where('email', 'hanako1@example.com')->firstOrFail()->password));
    }

    public function test_条件を強める前の弱いパスワードでも_ログインできる(): void
    {
        User::factory()->create(['email' => 'old@example.com', 'password' => 'abc']);

        $this->withHeaders($this->spaHeaders())
            ->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])
            ->postJson('/api/v1/login', ['email' => 'old@example.com', 'password' => 'abc'])
            ->assertOk();
    }

    public function test_ルール単体_メールとユーザー名が空なら_個人の値の検査は行わない(): void
    {
        $passes = fn (string $value): bool => Validator::make(['p' => $value], ['p' => [new PasswordPolicy]])->passes();

        $this->assertTrue($passes('Sunrise2026'));
        $this->assertFalse($passes('onlyletters'));
        $this->assertFalse($passes('Password123'));
    }

    public function test_よく使われるパスワードの一覧は_すべて英字と数字を含み8文字以上(): void
    {
        foreach (PasswordPolicy::COMMON_PASSWORDS as $password) {
            $this->assertGreaterThanOrEqual(8, mb_strlen($password), $password);
            $this->assertMatchesRegularExpression('/[A-Za-z]/', $password, $password);
            $this->assertMatchesRegularExpression('/[0-9]/', $password, $password);
            $this->assertSame(mb_strtolower($password), $password, $password);
        }
    }
}
