<?php

declare(strict_types=1);

namespace Tests\Feature\User;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】S-01 週開始曜日の設定と S-02 の取得（W-04）の Feature テスト。
 * docs/design/F-09_週開始曜日設定.md、tables/week_start_settings.md。P より前の 422（code・details）、
 * 記録の有無による保存の手順の違い、予定の取り消し、保存の競合の 409、他の利用者の分離を確かめる。
 */
class SettingsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today(); // 2026-11-16（月）。今週は 11/16〜11/22（未確定）。P は 2026-11-16
        $this->user = $this->signIn();
    }

    private function save(mixed $date): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->patchJson('/api/v1/user/settings', ['week_start_date' => $date]);
    }

    private function show(): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user/settings');
    }

    /**
     * @return list<string>
     */
    private function rows(?User $user = null): array
    {
        return WeekStartSetting::where('user_id', ($user ?? $this->user)->id)->orderBy('effective_from')->get()
            ->map(fn ($r): string => $r->effective_from->toDateString().'/'.$r->week_start_day)->all();
    }

    private function record(string $date = '2026-11-10'): void
    {
        ActivitySegment::factory()->create(['user_id' => $this->user->id, 'record_date' => $date]);
    }

    // ---- S-02 ----

    public function test_現在の設定_予定なし_選べる最初の日を返す(): void
    {
        $this->show()->assertOk()->assertExactJson(['data' => ['week_start_day' => 1, 'scheduled' => null, 'selectable_from' => '2026-11-16']]);
    }

    public function test_今週が確定済みなら選べる最初の日は翌週の初日(): void
    {
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-16']);

        $this->show()->assertOk()->assertJsonPath('data.selectable_from', '2026-11-23');
    }

    public function test_予定されている変更を返す(): void
    {
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 6, 'effective_from' => '2026-11-21']);

        $this->show()->assertOk()
            ->assertJsonPath('data.week_start_day', 1)
            ->assertJsonPath('data.scheduled', ['effective_from' => '2026-11-21', 'week_start_day' => 6]);
    }

    public function test_a_04にも選べる最初の日が含まれる(): void
    {
        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->assertOk()->assertJsonPath('data.week_start_selectable_from', '2026-11-16');
    }

    public function test_設定の取得は未ログインで401(): void
    {
        auth('web')->logout();

        $this->show()->assertUnauthorized();
    }

    // ---- S-01: 記録がない場合 ----

    public function test_記録がなければ全期間の開始曜日を書き換える(): void
    {
        $this->save('2026-11-21')->assertOk()->assertExactJson(['data' => ['week_start_day' => 6, 'effective_from' => '2026-11-21']]);

        $this->assertSame(['2000-01-01/6'], $this->rows());
        $this->assertSame(6, $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->json('data.week_start_day'));
    }

    public function test_記録がなければ予約の行を整理する(): void
    {
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-18']);
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 5, 'effective_from' => '2026-12-04']);

        $this->save('2026-11-22')->assertOk();

        $this->assertSame(['2000-01-01/0'], $this->rows());
    }

    // ---- S-01: 記録がある場合 ----

    public function test_記録があれば選んだ日から新しい曜日の行を追加し_過去は変わらない(): void
    {
        $this->record();

        $this->save('2026-11-21')->assertOk()->assertJsonPath('data.week_start_day', 6);

        $this->assertSame(['2000-01-01/1', '2026-11-21/6'], $this->rows());
        // 今日（11/16）に有効なのは月曜。切り替え前の最後の週は 11/16〜11/20 の5日間
        $this->assertSame(1, $this->withHeaders($this->spaHeaders())->getJson('/api/v1/user')->json('data.week_start_day'));
        $this->assertSame('2026-11-20', $this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-16')->json('data.end_date'));
        $this->show()->assertJsonPath('data.scheduled', ['effective_from' => '2026-11-21', 'week_start_day' => 6]);
    }

    public function test_現在と同じ曜日を選ぶと予定が取り消される(): void
    {
        $this->record();
        $this->save('2026-11-21')->assertOk();

        // 11/23 は月曜（現在と同じ）。予定されていた変更（11/21 から土曜）だけが取り消される
        $this->save('2026-11-23')->assertOk()->assertJsonPath('data.week_start_day', 1);

        $this->assertSame(['2000-01-01/1'], $this->rows());
        $this->show()->assertJsonPath('data.scheduled', null);
    }

    public function test_記録があれば予定を取り消して新しい予定だけが残る(): void
    {
        $this->record();
        $this->save('2026-11-21')->assertOk();

        $this->save('2026-11-28')->assertOk();

        $this->assertSame(['2000-01-01/1', '2026-11-28/6'], $this->rows());
    }

    public function test_最新の記録日より前の行は残る(): void
    {
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-04']);
        $this->record('2026-11-10');
        // 11/04（水）以降は水曜始まり。11/16 以降を土曜始まりに切り替える
        $this->today('2026-11-12 10:00:00');
        $this->record('2026-11-12');

        $this->save('2026-11-21')->assertOk();

        $this->assertSame(['2000-01-01/1', '2026-11-04/3', '2026-11-21/6'], $this->rows());
    }

    public function test_目標だけがある週や確定済みの週も記録として数える(): void
    {
        Week::factory()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09', 'weekly_goal' => '目標']);

        $this->save('2026-11-21')->assertOk();

        $this->assertSame(['2000-01-01/1', '2026-11-21/6'], $this->rows());
    }

    public function test_サマリーだけの記録でも記録がある扱い(): void
    {
        DailySummary::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-09']);

        $this->save('2026-11-21')->assertOk();

        $this->assertSame(['2000-01-01/1', '2026-11-21/6'], $this->rows());
    }

    public function test_入力の保存で作られただけの空の週は記録に数えない(): void
    {
        Week::factory()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);

        $this->save('2026-11-21')->assertOk();

        $this->assertSame(['2000-01-01/6'], $this->rows());
    }

    // ---- S-01: P より前 ----

    public function test_pより前の日付は422でcodeと選べる最初の日が返る(): void
    {
        $this->record();

        $this->save('2026-11-15')->assertUnprocessable()
            ->assertJsonPath('code', 'week_start_locked')
            ->assertJsonPath('details.selectable_from', '2026-11-16')
            ->assertJsonPath('errors.week_start_date.0', '週の開始日は、まだ確定していない現在進行中の週の初日（2026-11-16）以降の日付を選んでください。確定済みの週は変更できません。');

        $this->assertSame(['2000-01-01/1'], $this->rows());
    }

    public function test_pの日付そのものは選べる(): void
    {
        $this->record();

        $this->save('2026-11-16')->assertOk();
    }

    public function test_今週が確定済みなら翌週の初日より前は選べない(): void
    {
        $this->record();
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-16']);

        $this->save('2026-11-22')->assertUnprocessable()->assertJsonPath('details.selectable_from', '2026-11-23');
        $this->save('2026-11-23')->assertOk();
    }

    public function test_pより前の422では記録のない場合の整理も行われない(): void
    {
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-18']);

        $this->save('2026-11-01')->assertUnprocessable();

        $this->assertSame(['2000-01-01/1', '2026-11-18/3'], $this->rows());
    }

    // ---- 入力・競合・分離 ----

    public function test_不正な入力は422(): void
    {
        foreach ([null, '', '2026-02-30', '2026-13-01', 'abc', '2026-1-5', '1999-12-31', '2101-01-01', ['2026-11-21'], 20261121] as $bad) {
            $this->save($bad)->assertUnprocessable()->assertJsonValidationErrors(['week_start_date']);
        }
        $this->assertSame(['2000-01-01/1'], $this->rows());
    }

    public function test_保存が重なって_uniqu_e違反になったときは409(): void
    {
        $this->record('2026-11-20');
        // 11/20（金）に、曜日が合わない行がすでにある（同時保存が先に作った行を想定）
        WeekStartSetting::factory()->create(['user_id' => $this->user->id, 'week_start_day' => 3, 'effective_from' => '2026-11-20']);

        $this->save('2026-11-20')->assertStatus(409)->assertJsonPath('message', '設定の保存が重なりました。もう一度お試しください。');
    }

    public function test_他の利用者の設定は変わらない(): void
    {
        $other = User::factory()->create();
        WeekStartSetting::factory()->create(['user_id' => $other->id, 'week_start_day' => 2]);
        $this->record();

        $this->save('2026-11-21')->assertOk();

        $this->assertSame(['2000-01-01/2'], $this->rows($other));
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->save('2026-11-21')->assertUnauthorized();
    }
}
