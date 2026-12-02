<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\ActivityPreset;
use App\Models\User;
use App\Models\WeekStartSetting;
use App\UseCases\User\RegisterAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Tests\TestCase;

/**
 * 【新規作成】A-01 ユーザー登録の Feature テスト（docs/design/F-01_ユーザー登録.md の 6）。
 * 正常系より、入力エラー・重複・境界・ログイン済み・途中失敗のロールバックなど、異常系を重視する。
 */
class RegisterTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $override
     * @return array<string, mixed>
     */
    private function payload(array $override = []): array
    {
        return array_merge([
            'name' => '山田太郎',
            'email' => 'taro@example.com',
            'password' => 'Sunrise-2026a',
            'password_confirmation' => 'Sunrise-2026a',
        ], $override);
    }

    private function register(array $override = []): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson('/api/v1/register', $this->payload($override));
    }

    public function test_有効な4項目で登録するとログイン状態で201が返る(): void
    {
        $response = $this->register();

        $response->assertCreated()->assertJsonPath('data.name', '山田太郎')
            ->assertJsonPath('data.email', 'taro@example.com')
            ->assertJsonPath('data.week_start_day', 1)
            ->assertJsonPath('data.has_premium_access', false)
            ->assertJsonPath('data.doctor_memo', null)
            ->assertJsonMissingPath('data.password');
        $this->assertAuthenticated('web');
        $this->assertSame(1, User::count());
    }

    public function test_登録と同時に週開始曜日と初期の選択肢9件が作られる(): void
    {
        $this->register()->assertCreated();

        $user = User::firstOrFail();
        $setting = WeekStartSetting::where('user_id', $user->id)->sole();
        $this->assertSame(1, $setting->week_start_day);
        $this->assertSame('2000-01-01', $setting->effective_from->toDateString());

        $presets = $user->activityPresets()->orderBy('id')->get();
        $this->assertSame(['睡眠', '食事', '入浴', '散歩', '家事', 'TV', 'リワーク', '移動', '外出'], $presets->pluck('label')->all());
        $this->assertTrue($presets->first()->is_sleep);
        $this->assertSame(1, $presets->where('is_sleep', true)->count());
    }

    public function test_パスワードはハッシュで保存されメールは小文字になる(): void
    {
        $this->register(['email' => '  Taro@Example.COM '])->assertCreated();

        $user = User::firstOrFail();
        $this->assertSame('taro@example.com', $user->email);
        $this->assertNotSame('Sunrise-2026a', $user->password);
        $this->assertTrue(Hash::check('Sunrise-2026a', $user->password));
    }

    public function test_スマホの自動大文字化のメールで登録しても小文字で保存されそのメールでログインできる(): void
    {
        $this->register(['email' => 'Taro@Example.com'])->assertCreated();
        auth('web')->logout();

        $this->assertSame('taro@example.com', User::firstOrFail()->email);
        $this->withHeaders($this->spaHeaders())->postJson('/api/v1/login', ['email' => 'TARO@EXAMPLE.COM', 'password' => 'Sunrise-2026a'])
            ->assertOk()->assertJsonPath('data.email', 'taro@example.com');
    }

    public function test_登録してもメールは送られない(): void
    {
        Mail::fake();

        $this->register()->assertCreated();

        Mail::assertNothingSent();
        Mail::assertNothingQueued();
    }

    public function test_招待コードを付けても無視されプレミアムアクセスはfalseのまま(): void
    {
        $this->register(['invite_code' => 'REPACE2026', 'has_premium_access' => true])->assertCreated();

        $this->assertFalse(User::firstOrFail()->has_premium_access);
    }

    public function test_大文字小文字だけが違うメールは重複として422(): void
    {
        User::factory()->create(['email' => 'a@x.com']);

        $this->register(['email' => 'A@X.com'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email'])
            ->assertJsonPath('errors.email.0', 'このメールアドレスはすでに登録されています。');
        $this->assertSame(1, User::count());
    }

    public function test_必須項目が空だと項目ごとにエラーになる(): void
    {
        $this->withHeaders($this->spaHeaders())->postJson('/api/v1/register', [])
            ->assertUnprocessable()
            ->assertJsonPath('errors.name.0', 'ユーザー名は必須項目です。')
            ->assertJsonPath('errors.email.0', 'メールアドレスは必須項目です。')
            ->assertJsonPath('errors.password.0', 'パスワードは必須項目です。')
            ->assertJsonPath('errors.password_confirmation.0', 'パスワード（確認用）は必須項目です。');
        $this->assertSame(0, User::count());
    }

    public function test_空白だけのユーザー名は必須エラーになる(): void
    {
        $this->register(['name' => '   '])
            ->assertUnprocessable()
            ->assertJsonPath('errors.name.0', 'ユーザー名は必須項目です。');
    }

    public function test_ユーザー名は50文字まで可で51文字は422(): void
    {
        $this->register(['name' => str_repeat('あ', 50), 'email' => 'a@example.com'])->assertCreated();
        auth('web')->logout();

        $this->register(['name' => str_repeat('あ', 51), 'email' => 'b@example.com'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.name.0', 'ユーザー名は50文字以内で入力してください。');
        $this->assertSame(1, User::count());
    }

    public function test_絵文字を含む50コードポイントのユーザー名は可(): void
    {
        $this->register(['name' => str_repeat('😀', 50)])->assertCreated();
    }

    public function test_メールは形式の誤りと256文字を422にする(): void
    {
        $this->register(['email' => 'not-an-email'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'メールアドレスは正しい形式で入力してください。');

        $long = str_repeat('a', 245).'@example.com';
        $this->register(['email' => $long])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'メールアドレスは255文字以内で入力してください。');
    }

    public function test_パスワードは8文字まで可で7文字は422(): void
    {
        $this->register(['password' => 'abcdef1', 'password_confirmation' => 'abcdef1'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.password.0', 'パスワードは8文字以上で入力してください。');
        $this->assertSame(0, User::count());

        $this->register(['password' => 'abcdefg1', 'password_confirmation' => 'abcdefg1'])->assertCreated();
    }

    public function test_確認用のパスワードが一致しないと422(): void
    {
        $this->register(['password_confirmation' => 'Sunrise-2026b'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.password_confirmation.0', 'パスワード（確認用）がパスワードと一致しません。');
        $this->assertSame(0, User::count());
    }

    public function test_項目が配列など想定外の型だと500ではなく422になる(): void
    {
        $this->register(['name' => ['x'], 'email' => ['y'], 'password' => ['z']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password']);
    }

    public function test_ログイン済みで登録を呼ぶと403(): void
    {
        $this->actingAs(User::factory()->create(), 'web');

        $this->register(['email' => 'other@example.com'])->assertForbidden();
        $this->assertSame(1, User::count());
    }

    public function test_同時登録で_uniqu_e制約に衝突しても500にならず422になる(): void
    {
        User::factory()->create(['email' => 'race@example.com']);

        try {
            app(RegisterAction::class)->execute([
                'name' => '先に押した人',
                'email' => 'race@example.com',
                'password' => 'Sunrise-2026a',
            ]);
            $this->fail('ValidationException が投げられるはず');
        } catch (ValidationException $e) {
            $this->assertSame('このメールアドレスはすでに登録されています。', $e->errors()['email'][0]);
        }

        $this->assertSame(1, User::count());
        $this->assertSame(0, ActivityPreset::count());
    }

    public function test_途中で失敗すると利用者も初期データも作られない(): void
    {
        ActivityPreset::creating(function (): void {
            throw new RuntimeException('選択肢の作成に失敗');
        });

        $this->withoutExceptionHandling();
        try {
            $this->register();
            $this->fail('RuntimeException が投げられるはず');
        } catch (RuntimeException) {
            // 期待どおり
        }

        $this->assertSame(0, User::count());
        $this->assertSame(0, WeekStartSetting::count());
        $this->assertGuest('web');
    }

    public function test_csr_fトークンがない登録は419で拒否される(): void
    {
        // テスト中は CSRF の検査が省かれるため、本番と同じ環境名にして検査を有効にする
        $this->app['env'] = 'production';

        $this->withHeaders($this->spaHeaders())->postJson('/api/v1/register', $this->payload())
            ->assertStatus(419);
        $this->assertSame(0, User::count());
    }
}
