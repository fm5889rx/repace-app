<?php

declare(strict_types=1);

namespace Tests\Feature\Week;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-09 労いメッセージ（F-14）の Feature テスト。docs/design/F-14_週確定時の労いメッセージ.md の 4〜6。
 * 外部（Gemini API）へ送るのが集計の数値だけであること（日記・食事・行動の内容などを含まない）、
 * APIキー未設定・タイムアウト・HTTP エラー・不正な出力・100文字超えのときに定型文へ切り替わり、常に 200 になることを確かめる。
 * Http::fake() で外部を置き換え、実通信はしない（TestCase の Http::preventStrayRequests）。
 */
class EncouragementTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today('2026-11-23 10:00:00'); // 先週（11/16〜11/22）は終了している
        $this->user = $this->signIn();
        config(['repace.encouragement.api_key' => 'test-key', 'repace.encouragement.model' => 'gemini-3.5-flash-lite']);
        $this->confirmedWeekWithRecords();
    }

    private function confirmedWeekWithRecords(): void
    {
        $u = $this->user->id;
        foreach (['2026-11-16', '2026-11-17', '2026-11-18'] as $d) {
            ActivitySegment::factory()->create(['user_id' => $u, 'record_date' => $d, 'start_minute' => 0, 'end_minute' => 420, 'content' => '睡眠', 'is_sleep' => true]);
        }
        ActivitySegment::factory()->create(['user_id' => $u, 'record_date' => '2026-11-19', 'content' => '秘密の行動内容']);
        DailySummary::factory()->create(['user_id' => $u, 'record_date' => '2026-11-16', 'morning_mood' => 60, 'fatigue' => 40, 'breakfast' => '秘密の朝食', 'diary' => '秘密の日記']);
        DailySummary::factory()->create(['user_id' => $u, 'record_date' => '2026-11-17', 'morning_mood' => 70, 'fatigue' => 30, 'diary' => '秘密の日記2']);
        Week::factory()->confirmed()->create(['user_id' => $u, 'start_date' => '2026-11-16', 'weekly_goal' => '秘密の目標', 'weekly_reflection' => '秘密の所感']);
    }

    private function ask(string $start = '2026-11-16'): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson("/api/v1/weeks/{$start}/encouragement");
    }

    private function gemini(string $text): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => [['content' => ['parts' => [['text' => $text]]]]]])]);
    }

    public function test_生成した文をaiとして返す(): void
    {
        $this->gemini('今週は4日分の記録が残りました。おつかれさまでした。');

        $this->ask()->assertOk()
            ->assertExactJson(['data' => ['message' => '今週は4日分の記録が残りました。おつかれさまでした。', 'source' => 'ai']]);
    }

    public function test_外部へ送るのは集計の数値だけで_自由記述や個人情報は含まれない(): void
    {
        $this->gemini('今週もおつかれさまでした。');

        $this->ask()->assertOk();

        Http::assertSent(function (Request $request): bool {
            // 日本語が \uXXXX にならないよう、そのまま文字列にして調べる
            $body = (string) json_encode($request->data(), JSON_UNESCAPED_UNICODE);
            // 送ってはいけないもの
            foreach (['秘密の', '診察', '散歩', '食事', '日記', $this->user->email, $this->user->name, $this->user->id, '2026-11', '2026'] as $secret) {
                if (str_contains($body, (string) $secret)) {
                    return false;
                }
            }

            // 送ってよい集計の数値は含まれる（記録した日数4日、朝の気分の平均65、疲労感の平均35、平均睡眠7.0時間）
            return str_contains($body, '4日') && str_contains($body, '7')
                && str_contains($body, '65') && str_contains($body, '35')
                && $request->hasHeader('x-goog-api-key', 'test-key')
                && str_contains($request->url(), 'gemini-3.5-flash-lite:generateContent')
                && ! str_contains($request->url(), 'test-key');
        });
    }

    public function test_待ちは設定の秒数までで1回だけ呼ぶ(): void
    {
        $this->gemini('今週もおつかれさまでした。');
        config(['repace.encouragement.timeout' => 3]);

        $this->ask()->assertOk();

        Http::assertSentCount(1);
    }

    public function test_ap_iキー未設定なら外部を呼ばず定型文(): void
    {
        config(['repace.encouragement.api_key' => '']);
        Http::fake();

        $this->ask()->assertOk()
            ->assertJsonPath('data.source', 'fallback')
            ->assertJsonPath('data.message', '今週は4日分の記録が残りました。平均の睡眠は約7.0時間でした。今週もおつかれさまでした。ゆっくり休んでくださいね。');

        Http::assertNothingSent();
    }

    public function test_タイムアウトや通信エラーは定型文で200(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => fn () => throw new ConnectionException('cURL error 28: Operation timed out')]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
    }

    public function test_想定外の例外が起きても定型文で200(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => fn () => throw new \RuntimeException('想定外のエラー')]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
    }

    public function test_本文のない応答は定型文で200_ブロック理由があっても同じ(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => [['finishReason' => 'SAFETY']], 'promptFeedback' => ['blockReason' => 'SAFETY']])]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
    }

    public function test_400のあと再送しても失敗なら定型文で200(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::sequence()
            ->push(['error' => ['message' => 'bad']], 400)
            ->push(['error' => ['message' => 'bad']], 400)]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
    }

    public function test_htt_pエラーや無料枠の上限は定型文で200(): void
    {
        foreach ([500, 503, 429, 403, 400] as $status) {
            Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['error' => ['message' => 'quota']], $status)]);

            $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
        }
    }

    public function test_不正な出力は定型文になる(): void
    {
        $bad = [
            '',
            '   ',
            str_repeat('あ', 101),
            "1行目\n2行目",
            '次の診察で、医師に相談するべきです。',
            '今週も頑張ってください。',
        ];
        foreach ($bad as $text) {
            Cache::flush(); // 呼びすぎの制限（1分に5回）に当たらないようにする
            $this->gemini($text);
            $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
        }

        Http::fake(['generativelanguage.googleapis.com/*' => Http::response('これはJSONではない', 200)]);
        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => []])]);
        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');
    }

    public function test_100文字ちょうどの文は採用される(): void
    {
        $this->gemini(str_repeat('あ', 100));

        $this->ask()->assertOk()->assertJsonPath('data.source', 'ai');
    }

    public function test_定型文は100文字以内で評価をしない(): void
    {
        config(['repace.encouragement.api_key' => '']);

        $message = $this->ask()->json('data.message');

        $this->assertLessThanOrEqual(100, mb_strlen($message));
        $this->assertStringNotContainsString('よく', $message);
    }

    public function test_記録のない週は外部を呼ばず専用の定型文(): void
    {
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);
        Http::fake();

        $this->ask('2026-11-09')->assertOk()->assertJsonPath('data.source', 'fallback');

        Http::assertNothingSent();
    }

    public function test_確定していない週は409(): void
    {
        Week::factory()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);
        Http::fake();

        $this->ask('2026-11-09')->assertStatus(409)->assertJsonPath('message', 'この週はまだ完成していません。');
        $this->ask('2026-11-02')->assertStatus(409); // 行がない週も同じ
        Http::assertNothingSent();
    }

    public function test_週の開始日でない日付_今週より先_不正は422(): void
    {
        $this->ask('2026-11-18')->assertUnprocessable();
        $this->ask('2026-11-30')->assertUnprocessable();
        $this->ask('abc')->assertUnprocessable();
    }

    public function test_他の利用者の週は使われない(): void
    {
        $other = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $other->id]);
        Week::factory()->confirmed()->create(['user_id' => $other->id, 'start_date' => '2026-11-09']);
        $this->signIn($other);
        Http::fake();

        // 他の利用者の確定済みの週（11/9）ではなく、自分の週を見る。自分の 11/16 は行がなく 409
        $this->ask('2026-11-16')->assertStatus(409);
    }

    public function test_呼びすぎると429(): void
    {
        $this->gemini('今週もおつかれさまでした。');

        for ($i = 0; $i < 5; $i++) {
            $this->ask()->assertOk();
        }

        $this->ask()->assertStatus(429)->assertJsonPath('message', '試行回数が多すぎます。しばらくしてからやり直してください。');
    }

    public function test_何も保存しない(): void
    {
        $this->gemini('今週もおつかれさまでした。');
        $before = [Week::count(), DailySummary::count(), ActivitySegment::count()];

        $this->ask()->assertOk();

        $this->assertSame($before, [Week::count(), DailySummary::count(), ActivitySegment::count()]);
    }

    public function test_生成した文と集計の数値はログに出さない(): void
    {
        Log::spy();
        $this->gemini('ログに出てはいけない文です。');

        $this->ask()->assertOk();

        Log::shouldNotHaveReceived('info');
        Log::shouldNotHaveReceived('warning');
    }

    public function test_検査で捨てた理由だけをログに残し_生成文は残さない(): void
    {
        Log::spy();
        $this->gemini('ゆっくり休んでください。秘密の生成文');
        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');

        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $m, array $ctx): bool => ($ctx['reason'] ?? null) === 'forbidden_word' && ! str_contains(json_encode($ctx, JSON_UNESCAPED_UNICODE), '秘密'));

    }

    public function test_googleに拒否された状態だけをログに残す(): void
    {
        Log::spy();
        Http::fake(['*' => Http::response(['error' => ['status' => 'NOT_FOUND']], 404)]);
        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');

        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $m, array $ctx): bool => ($ctx['http_status'] ?? null) === 404 && ($ctx['google_status'] ?? null) === 'NOT_FOUND');
    }

    public function test_思考の設定が400で拒否されたら_外して再送し_a_iの文を返す(): void
    {
        Http::fake(['*' => Http::sequence()
            ->push(['error' => ['status' => 'INVALID_ARGUMENT', 'message' => 'thinking not supported']], 400)
            ->push(['candidates' => [['content' => ['parts' => [['text' => 'おつかれさまでした。']]]]]], 200)]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'ai');

        Http::assertSentCount(2);
        Http::assertSent(fn (Request $r): bool => ! isset($r->data()['generationConfig']['thinkingConfig']));
    }

    public function test_再送しても400ならエラーの説明文をログに残して定型文にする(): void
    {
        Log::spy();
        Http::fake(['*' => Http::response(['error' => ['status' => 'INVALID_ARGUMENT', 'message' => 'API key not valid']], 400)]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');

        Http::assertSentCount(2);
        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $m, array $ctx): bool => ($ctx['google_message'] ?? null) === 'API key not valid');
    }

    public function test_通信エラーの原因だけをログに残し_キーと生成文は残さない(): void
    {
        Log::spy();
        Http::fake(['generativelanguage.googleapis.com/*' => fn () => throw new ConnectionException('cURL error 28: Operation timed out after 3001 milliseconds')]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');

        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $m, array $ctx): bool => ($ctx['exception'] ?? null) === ConnectionException::class
            && str_contains((string) ($ctx['detail'] ?? ''), 'cURL error 28')
            && ! str_contains(json_encode($ctx, JSON_UNESCAPED_UNICODE), 'test-key'));
    }

    public function test_確認コマンドは_キー未設定なら失敗して通信しない(): void
    {
        config(['repace.encouragement.api_key' => '']);

        $this->artisan('encouragement:check')->expectsOutputToContain('未設定')->assertFailed();

        Http::assertNothingSent();
    }

    public function test_確認コマンドは_a_iの文が取れれば成功し_キーの値を表示しない(): void
    {
        $this->gemini('おつかれさまでした。');

        $this->artisan('encouragement:check --model=gemini-x --timeout=5')
            ->expectsOutputToContain('source: ai')
            ->doesntExpectOutputToContain('test-key')
            ->assertSuccessful();
    }

    public function test_考える量の設定は_モデルの世代に合わせて付ける(): void
    {
        $this->gemini('おつかれさまでした。');
        $this->ask()->assertOk();
        Http::assertSent(fn (Request $r): bool => ($r->data()['generationConfig']['thinkingConfig'] ?? null) === ['thinkingLevel' => 'minimal']);

        config(['repace.encouragement.model' => 'gemini-2.5-flash']);
        $this->gemini('おつかれさまでした。');
        $this->ask()->assertOk();
        Http::assertSent(fn (Request $r): bool => ($r->data()['generationConfig']['thinkingConfig'] ?? null) === ['thinkingBudget' => 0]);

        config(['repace.encouragement.model' => 'gemini-unknown']);
        $this->gemini('おつかれさまでした。');
        $this->ask()->assertOk();
        Http::assertSent(fn (Request $r): bool => ! isset($r->data()['generationConfig']['thinkingConfig']) && str_contains($r->url(), 'gemini-unknown'));
    }

    public function test_混雑の503なら_もう一度だけ送り_a_iの文を返す(): void
    {
        Http::fake(['*' => Http::sequence()
            ->push(['error' => ['status' => 'UNAVAILABLE', 'message' => 'high demand']], 503)
            ->push(['candidates' => [['content' => ['parts' => [['text' => 'おつかれさまでした。']]]]]], 200)]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'ai');

        Http::assertSentCount(2);
    }

    public function test_503が続くなら_2回で諦めて定型文にする(): void
    {
        Http::fake(['*' => Http::response(['error' => ['status' => 'UNAVAILABLE']], 503)]);

        $this->ask()->assertOk()->assertJsonPath('data.source', 'fallback');

        Http::assertSentCount(2);
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->ask()->assertUnauthorized();
    }
}
