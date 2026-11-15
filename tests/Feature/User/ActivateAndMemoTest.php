<?php

declare(strict_types=1);

namespace Tests\Feature\User;

use App\Models\User;
use App\Models\Week;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】A-05 アクティベーション（招待コード）と A-06 診察メモの Feature テスト。
 * docs/design/PDF出力のアクティベーション.md の 5、docs/design/F-12_診察メモ.md。
 * 不一致・空・型の誤り・総当たり（1分に5回）の 429、500文字の境界、他の利用者の分離などの異常系を重視する。
 */
class ActivateAndMemoTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today();
        $this->user = $this->signIn();
        config(['repace.activation_code' => 'REPACE2026']);
    }

    private function activate(mixed $code): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->patchJson('/api/v1/user/activate', ['invite_code' => $code]);
    }

    private function memo(mixed $memo): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->putJson('/api/v1/user/doctor-memo', ['doctor_memo' => $memo]);
    }

    private function premium(): bool
    {
        return (bool) $this->user->fresh()->has_premium_access;
    }

    // ---- A-05 ----

    public function test_正しいコードでプレミアムアクセスが有効になる(): void
    {
        $this->activate('REPACE2026')->assertOk()
            ->assertJsonPath('data.has_premium_access', true)
            ->assertJsonPath('data.email', $this->user->email);

        $this->assertTrue($this->premium());
    }

    public function test_前後の空白と大文字小文字の違いは通る(): void
    {
        $this->activate('  repace2026 ')->assertOk();
        $this->assertTrue($this->premium());

        $this->user->forceFill(['has_premium_access' => false])->save();
        $this->activate('Repace2026')->assertOk();
        $this->assertTrue($this->premium());
    }

    public function test_違うコードは422で変わらない(): void
    {
        foreach (['WRONG', 'REPACE2027', 'REPACE 2026', 'REPACE20260', str_repeat('A', 10000), '0', 'null'] as $bad) {
            Cache::flush(); // 1分に5回の制限に当たらないようにする
            $this->activate($bad)->assertUnprocessable()
                ->assertJsonPath('message', 'コードが正しくありません。')
                ->assertJsonPath('errors.invite_code.0', 'コードが正しくありません。');
        }
        $this->assertFalse($this->premium());
    }

    public function test_空や型の誤りは422で変わらない(): void
    {
        foreach (['', '   ', null, ['REPACE2026'], 12345, true] as $bad) {
            Cache::flush();
            $this->activate($bad)->assertUnprocessable()->assertJsonValidationErrors(['invite_code']);
        }
        $this->withHeaders($this->spaHeaders())->patchJson('/api/v1/user/activate', [])->assertUnprocessable();
        $this->assertFalse($this->premium());
    }

    public function test_設定が空のときはどんなコードも一致しない(): void
    {
        foreach ([null, ''] as $unset) {
            config(['repace.activation_code' => $unset]);

            $this->activate('REPACE2026')->assertUnprocessable();
            $this->activate('null')->assertUnprocessable();
        }
        $this->assertFalse($this->premium());
    }

    public function test_すでに有効な利用者が呼んでもそのまま200(): void
    {
        $this->user->forceFill(['has_premium_access' => true])->save();

        $this->activate('REPACE2026')->assertOk()->assertJsonPath('data.has_premium_access', true);
    }

    public function test_1分に5回までで6回目は429(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->activate('WRONG'.$i)->assertUnprocessable();
        }

        $this->activate('WRONG')->assertStatus(429)->assertJsonPath('message', '試行回数が多すぎます。しばらくしてからやり直してください。');
        // 制限中は、正しいコードでも通らない
        $this->activate('REPACE2026')->assertStatus(429);
        $this->assertFalse($this->premium());
    }

    public function test_制限は利用者ごと(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->activate('WRONG'.$i);
        }
        $this->activate('WRONG')->assertStatus(429);

        // 別の利用者でログインし直す（テストでは、認証のキャッシュを捨てて、利用者を切り替える）
        app('auth')->forgetGuards();
        $this->signIn(User::factory()->create());

        $this->activate('REPACE2026')->assertOk();
    }

    public function test_1分たつと再び試せる(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->activate('WRONG'.$i);
        }
        $this->activate('WRONG')->assertStatus(429);

        $this->today('2026-11-16 12:01:05');

        $this->activate('REPACE2026')->assertOk();
    }

    public function test_他の利用者のプレミアムは変わらない(): void
    {
        $other = User::factory()->create();

        $this->activate('REPACE2026')->assertOk();

        $this->assertFalse((bool) $other->fresh()->has_premium_access);
    }

    public function test_コードを一括代入で偽装できない(): void
    {
        $this->withHeaders($this->spaHeaders())->patchJson('/api/v1/user/activate', ['invite_code' => 'WRONG', 'has_premium_access' => true])->assertUnprocessable();

        $this->assertFalse($this->premium());
    }

    public function test_アクティベーションは未ログインで401(): void
    {
        auth('web')->logout();

        $this->activate('REPACE2026')->assertUnauthorized();
    }

    // ---- A-06 ----

    public function test_診察メモを保存して_a_04で返る(): void
    {
        $this->memo('夜に目が覚める。復職の時期を相談したい。')->assertOk()
            ->assertExactJson(['data' => ['doctor_memo' => '夜に目が覚める。復職の時期を相談したい。']]);

        $this->assertSame('夜に目が覚める。復職の時期を相談したい。', $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->json('data.doctor_memo'));
    }

    public function test_空文字と空白だけはnullに戻り_前後の空白は除かれる(): void
    {
        $this->memo('  メモ ')->assertOk()->assertJsonPath('data.doctor_memo', 'メモ');

        $this->memo('')->assertOk()->assertJsonPath('data.doctor_memo', null);
        $this->memo('メモ')->assertOk();
        $this->memo('   ')->assertOk()->assertJsonPath('data.doctor_memo', null);
        $this->memo('メモ')->assertOk();
        $this->memo(null)->assertOk()->assertJsonPath('data.doctor_memo', null);
        $this->assertNull($this->user->fresh()->doctor_memo);
    }

    public function test_500文字まで可で501文字は422で変わらない(): void
    {
        $this->memo(str_repeat('あ', 500))->assertOk();
        $this->memo(str_repeat('😀', 500))->assertOk();

        $this->memo(str_repeat('あ', 501))->assertUnprocessable()->assertJsonPath('errors.doctor_memo.0', '診察メモは500文字以内で入力してください。');
        $this->assertSame(str_repeat('😀', 500), $this->user->fresh()->doctor_memo);
    }

    public function test_改行は1文字として数える(): void
    {
        $this->memo(str_repeat('あ', 249)."\r\n".str_repeat('い', 250))->assertOk();
        $this->memo(str_repeat('あ', 250)."\r\n".str_repeat('い', 250))->assertUnprocessable();
        $this->assertStringNotContainsString("\r", (string) $this->user->fresh()->doctor_memo);
    }

    public function test_キーの欠落と型の誤りは422(): void
    {
        $this->withHeaders($this->spaHeaders())->putJson('/api/v1/user/doctor-memo', [])->assertUnprocessable()->assertJsonValidationErrors(['doctor_memo']);
        $this->memo(['x'])->assertUnprocessable();
        $this->memo(123)->assertUnprocessable();
    }

    public function test_確定済みの週があっても保存できる(): void
    {
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-16']);

        $this->memo('確定後も書ける')->assertOk();
    }

    public function test_他の利用者の診察メモは見えず変わらない(): void
    {
        $other = User::factory()->create();
        $other->forceFill(['doctor_memo' => '他人のメモ'])->save();

        $this->memo('自分のメモ')->assertOk();

        $this->assertSame('他人のメモ', $other->fresh()->doctor_memo);
        $this->assertSame('自分のメモ', $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->json('data.doctor_memo'));
    }

    public function test_診察メモは未ログインで401(): void
    {
        auth('web')->logout();

        $this->memo('x')->assertUnauthorized();
    }
}
