<?php

declare(strict_types=1);

namespace Tests\Feature\Summary;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-03 サマリーの保存と R-06 日の削除の Feature テスト。
 * docs/design/F-04・F-05・F-03、tables/daily_summaries.md。一部だけの更新、null での消去、空の行の削除、
 * 食事の合計70文字・日記90文字の境界、確定済みの週の 409、日付の範囲などの異常系を重視する。
 */
class SummaryTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today(); // 2026-11-16（月）。今週は 11/16〜11/22
        $this->user = $this->signIn();
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function save(string $date, array $body): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->patchJson("/api/v1/days/{$date}/summary", $body);
    }

    private function row(string $date = '2026-11-16'): ?DailySummary
    {
        return DailySummary::where('user_id', $this->user->id)->where('record_date', $date)->first();
    }

    public function test_保存すると日のサマリー全体が返り_再取得でも同じ内容(): void
    {
        $this->save('2026-11-16', ['morning_mood' => 60, 'fatigue' => 35, 'day_mood' => 70, 'breakfast' => 'トースト', 'lunch' => 'カレースパ', 'dinner' => '豚しゃぶ', 'alcohol' => 'ビール500', 'diary' => '午前は集中できた'])
            ->assertOk()
            ->assertJsonPath('data.date', '2026-11-16')
            ->assertJsonPath('data.summary.lunch', 'カレースパ')
            ->assertJsonPath('data.summary.snack', null)
            ->assertJsonPath('data.summary.fatigue', 35);

        $r = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-16')->json('data.days.0.summary');
        $this->assertSame('ビール500', $r['alcohol']);
        $this->assertSame(60, $r['morning_mood']);
    }

    public function test_一部の項目だけ送ると他の項目は変わらない(): void
    {
        $this->save('2026-11-16', ['morning_mood' => 60, 'lunch' => '昼', 'diary' => '日記'])->assertOk();

        $this->save('2026-11-16', ['breakfast' => '朝'])->assertOk()
            ->assertJsonPath('data.summary.breakfast', '朝')
            ->assertJsonPath('data.summary.lunch', '昼')
            ->assertJsonPath('data.summary.diary', '日記')
            ->assertJsonPath('data.summary.morning_mood', 60);
        $this->assertSame(1, DailySummary::count());
    }

    public function test_nullを送ると消去され_送らない項目は残る(): void
    {
        $this->save('2026-11-16', ['lunch' => '昼', 'dinner' => '夜'])->assertOk();

        $this->save('2026-11-16', ['lunch' => null])->assertOk()
            ->assertJsonPath('data.summary.lunch', null)->assertJsonPath('data.summary.dinner', '夜');
    }

    public function test_空文字と空白だけはnullとして扱い_前後の空白は除かれる(): void
    {
        $this->save('2026-11-16', ['breakfast' => '  トースト ', 'lunch' => '', 'snack' => '   ', 'dinner' => '夜'])->assertOk()
            ->assertJsonPath('data.summary.breakfast', 'トースト')
            ->assertJsonPath('data.summary.lunch', null)
            ->assertJsonPath('data.summary.snack', null);
    }

    public function test_すべての項目が空になった行は削除される(): void
    {
        $this->save('2026-11-16', ['morning_mood' => 60, 'lunch' => '昼'])->assertOk();
        $this->assertNotNull($this->row());

        $this->save('2026-11-16', ['morning_mood' => null])->assertOk()->assertJsonPath('data.summary.lunch', '昼');
        $this->assertNotNull($this->row());

        $this->save('2026-11-16', ['lunch' => ''])->assertOk()->assertJsonPath('data.summary.morning_mood', null);

        $this->assertNull($this->row());
        $this->assertSame(0, DailySummary::count());
    }

    public function test_空の送信だけでは行が作られない(): void
    {
        $this->save('2026-11-16', [])->assertOk();
        $this->save('2026-11-16', ['lunch' => null, 'diary' => ''])->assertOk();

        $this->assertSame(0, DailySummary::count());
    }

    public function test_気分と疲労感は5から100の5刻み(): void
    {
        $this->save('2026-11-16', ['morning_mood' => 5, 'fatigue' => 100, 'day_mood' => 55])->assertOk();

        foreach ([0, 4, 7, 101, 105, -5, 'abc', 5.5, [5]] as $bad) {
            foreach (['morning_mood', 'fatigue', 'day_mood'] as $key) {
                $this->save('2026-11-17', [$key => $bad])->assertUnprocessable()->assertJsonValidationErrors([$key]);
            }
        }
        $this->assertNull($this->row('2026-11-17'));
    }

    public function test_食事の合計は70文字ちょうどまで可で71文字は422(): void
    {
        $this->save('2026-11-16', ['breakfast' => str_repeat('あ', 30), 'lunch' => str_repeat('い', 20), 'dinner' => str_repeat('う', 10), 'snack' => str_repeat('え', 5), 'alcohol' => str_repeat('お', 5)])->assertOk();

        // 保存済みの項目と合わせて71文字になる（1文字だけ送っても超える）
        $this->save('2026-11-16', ['snack' => str_repeat('え', 6)])->assertUnprocessable()
            ->assertJsonPath('errors.meals.0', '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。');
        $this->assertSame(5, mb_strlen((string) $this->row()->snack));
    }

    public function test_食事は絵文字もコードポイントで数える(): void
    {
        $this->save('2026-11-16', ['breakfast' => str_repeat('😀', 70)])->assertOk();
        $this->save('2026-11-17', ['breakfast' => str_repeat('😀', 71)])->assertUnprocessable();
    }

    public function test_食事の合計が消すことで減れば_続けて保存できる(): void
    {
        $this->save('2026-11-16', ['breakfast' => str_repeat('あ', 70)])->assertOk();

        $this->save('2026-11-16', ['breakfast' => null, 'lunch' => str_repeat('い', 70)])->assertOk();
    }

    public function test_日記は90文字まで可で91文字は422(): void
    {
        $this->save('2026-11-16', ['diary' => str_repeat('あ', 90)])->assertOk();
        $this->save('2026-11-17', ['diary' => str_repeat('あ', 91)])->assertUnprocessable()
            ->assertJsonPath('errors.diary.0', '日記は90文字以内で入力してください。');
        $this->assertNull($this->row('2026-11-17'));
    }

    public function test_日記の改行は1文字として数える(): void
    {
        $this->save('2026-11-16', ['diary' => str_repeat('あ', 44)."\r\n".str_repeat('い', 45)])->assertOk();
        $this->save('2026-11-17', ['diary' => str_repeat('あ', 44)."\r\n".str_repeat('い', 46)])->assertUnprocessable();
        $this->assertStringContainsString("\n", (string) $this->row()->diary);
        $this->assertStringNotContainsString("\r", (string) $this->row()->diary);
    }

    public function test_型の誤りは500ではなく422(): void
    {
        $this->save('2026-11-16', ['diary' => ['x'], 'lunch' => ['y'], 'breakfast' => 12345])->assertUnprocessable()
            ->assertJsonValidationErrors(['diary', 'lunch']);
    }

    public function test_今週の最終日は可で_翌日と不正な日付は422(): void
    {
        $this->save('2026-11-22', ['lunch' => '昼'])->assertOk();
        $this->save('2026-11-23', ['lunch' => '昼'])->assertUnprocessable()
            ->assertJsonPath('errors.date.0', 'この日付はまだ入力できません。今週までの日付を指定してください。');
        $this->save('1999-12-31', ['lunch' => '昼'])->assertUnprocessable();
        $this->save('2026-02-30', ['lunch' => '昼'])->assertUnprocessable()->assertJsonValidationErrors(['date']);
        $this->assertSame(1, DailySummary::count());
    }

    public function test_確定済みの週は409で_d_bは変わらない(): void
    {
        $this->save('2026-11-10', ['lunch' => '昼', 'diary' => '日記'])->assertOk();
        Week::where('user_id', $this->user->id)->firstOrFail()->forceFill(['is_confirmed' => true, 'confirmed_at' => '2026-11-16 08:00:00', 'weekly_reflection' => '確定'])->save();

        $this->save('2026-11-10', ['lunch' => '変更'])->assertStatus(409)
            ->assertJsonPath('message', 'この週は確定済みのため、変更できません。閲覧と印刷のみできます。');
        $this->save('2026-11-10', ['lunch' => null, 'diary' => null])->assertStatus(409);

        $this->assertSame('昼', $this->row('2026-11-10')->lunch);
        $this->assertSame('日記', $this->row('2026-11-10')->diary);
    }

    public function test_週の行が遅延作成される(): void
    {
        $this->assertSame(0, Week::count());

        $this->save('2026-11-16', ['lunch' => '昼'])->assertOk();
        $this->save('2026-11-17', ['lunch' => '昼'])->assertOk();

        $this->assertSame(1, Week::count());
    }

    public function test_他の利用者の行は変わらない(): void
    {
        $other = User::factory()->create();
        DailySummary::factory()->create(['user_id' => $other->id, 'record_date' => '2026-11-16', 'lunch' => '他人の昼']);

        $this->save('2026-11-16', ['lunch' => '自分の昼'])->assertOk();

        $this->assertSame('他人の昼', DailySummary::where('user_id', $other->id)->value('lunch'));
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->save('2026-11-16', ['lunch' => 'x'])->assertUnauthorized();
        $this->remove('2026-11-16')->assertUnauthorized();
    }

    // ---- R-06 日の削除 ----

    private function remove(string $date): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->deleteJson("/api/v1/days/{$date}");
    }

    public function test_日の削除でその日の区間とサマリーが消え_他の日は残る(): void
    {
        $this->save('2026-11-16', ['lunch' => '昼'])->assertOk();
        $this->save('2026-11-17', ['lunch' => '昼'])->assertOk();
        ActivitySegment::factory()->count(2)->create(['user_id' => $this->user->id, 'record_date' => '2026-11-16']);
        ActivitySegment::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-17']);

        $this->remove('2026-11-16')->assertNoContent();

        $this->assertSame(0, ActivitySegment::where('record_date', '2026-11-16')->count());
        $this->assertNull($this->row('2026-11-16'));
        $this->assertSame(1, ActivitySegment::where('record_date', '2026-11-17')->count());
        $this->assertNotNull($this->row('2026-11-17'));
    }

    public function test_日の削除は選択肢の利用回数を減らさない(): void
    {
        $preset = ActivityPreset::create(['user_id' => $this->user->id, 'label' => '散歩', 'use_count' => 3]);
        ActivitySegment::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-16', 'content' => '散歩']);

        $this->remove('2026-11-16')->assertNoContent();

        $this->assertSame(3, $preset->fresh()->use_count);
    }

    public function test_日の削除は確定済みの週で409_範囲外で422_他人は影響なし(): void
    {
        ActivitySegment::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-10']);
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);
        $other = User::factory()->create();
        ActivitySegment::factory()->create(['user_id' => $other->id, 'record_date' => '2026-11-16']);

        $this->remove('2026-11-10')->assertStatus(409);
        $this->assertSame(1, ActivitySegment::where('user_id', $this->user->id)->count());

        $this->remove('2026-11-23')->assertUnprocessable();
        $this->remove('abc')->assertUnprocessable();

        $this->remove('2026-11-16')->assertNoContent();
        $this->assertSame(1, ActivitySegment::where('user_id', $other->id)->count());
    }

    public function test_記録がない日の削除も204(): void
    {
        $this->remove('2026-11-16')->assertNoContent();
    }
}
