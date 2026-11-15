<?php

declare(strict_types=1);

namespace Tests\Feature\Activity;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\User;
use App\Models\Week;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use RuntimeException;
use Tests\TestCase;

/**
 * 【新規作成】R-02 行動記録の保存（その日の区間の置き換え。過去日のコピー F-13 も同じ API）の Feature テスト。
 * docs/design/F-03_24時間行動記録入力.md の 3〜6、tables/activity_segments.md・weeks.md・activity_presets.md。
 * 重なり3つの 422、確定済みの週の 409、日付の範囲、15分刻み、学習、ロールバックなどの異常系を重視する。
 */
class SaveActivitiesTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->today(); // 2026-11-16（月）。今週は 11/16〜11/22
        $this->user = $this->signIn();
        foreach (ActivityPreset::INITIAL_LABELS as $label) {
            ActivityPreset::create(['user_id' => $this->user->id, 'label' => $label, 'is_sleep' => $label === '睡眠']);
        }
    }

    /**
     * @param  list<array<string, mixed>>|null  $segments
     */
    private function save(string $date, ?array $segments): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->putJson("/api/v1/days/{$date}/activities", $segments === null ? [] : ['segments' => $segments]);
    }

    /**
     * @return array<string, mixed>
     */
    private function s(string $start, string $end, string $content = '診察', array $extra = []): array
    {
        return ['start' => $start, 'end' => $end, 'content' => $content] + $extra;
    }

    private function rows(?User $user = null, ?string $date = null): int
    {
        $q = ActivitySegment::where('user_id', ($user ?? $this->user)->id);
        if ($date !== null) {
            $q->where('record_date', $date);
        }

        return $q->count();
    }

    public function test_区間を保存すると保存後の区間と睡眠時間が返る(): void
    {
        $this->save('2026-11-16', [
            $this->s('09:00', '09:30', '診察', ['is_highlight' => true]),
            $this->s('00:00', '07:30', '睡眠', ['is_sleep' => true]),
        ])->assertOk()
            ->assertJsonPath('data.date', '2026-11-16')
            ->assertJsonPath('data.sleep_hours', 7.5)
            ->assertJsonPath('data.segments.0.start', '00:00')
            ->assertJsonPath('data.segments.1.is_highlight', true)
            ->assertJsonCount(2, 'data.segments');
        $this->assertSame(2, $this->rows());
        $this->assertDatabaseHas('activity_segments', ['record_date' => '2026-11-16', 'start_minute' => 540, 'end_minute' => 570]);
    }

    public function test_その日の区間を丸ごと置き換え_他の日は変わらない(): void
    {
        $this->save('2026-11-17', [$this->s('10:00', '11:00', '散歩')])->assertOk();
        $this->save('2026-11-16', [$this->s('09:00', '09:30', '診察'), $this->s('12:00', '13:00', '食事')])->assertOk();

        $this->save('2026-11-16', [$this->s('15:00', '16:00', '家事')])->assertOk()->assertJsonCount(1, 'data.segments');

        $this->assertSame(1, $this->rows(null, '2026-11-16'));
        $this->assertSame(1, $this->rows(null, '2026-11-17'));
        $this->assertSame('家事', ActivitySegment::where('record_date', '2026-11-16')->value('content'));
    }

    public function test_空の配列でその日の区間がすべて消える(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '09:30')])->assertOk();

        $this->save('2026-11-16', [])->assertOk()->assertJsonPath('data.segments', [])->assertJsonPath('data.sleep_hours', 0);

        $this->assertSame(0, $this->rows());
    }

    public function test_他の日のコピーと同じ区間をそのまま送って置き換えられる(): void
    {
        $this->save('2026-11-10', [$this->s('00:00', '07:00', '睡眠', ['is_sleep' => true]), $this->s('10:00', '15:00', 'リワーク')])->assertOk();
        $copied = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-10')->json('data.days.1.segments');
        $this->save('2026-11-16', [$this->s('20:00', '21:00', '入浴')])->assertOk();

        $this->save('2026-11-16', $copied)->assertOk()->assertJsonPath('data.segments', $copied);

        $this->assertSame(2, $this->rows(null, '2026-11-16'));
        $this->assertSame(2, $this->rows(null, '2026-11-10'));
    }

    public function test_行動内容は前後の空白を除いて英字が大文字になる(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '  Tv視聴 '), $this->s('10:00', '11:00', 'netflix')])
            ->assertOk()
            ->assertJsonPath('data.segments.0.content', 'TV視聴')
            ->assertJsonPath('data.segments.1.content', 'NETFLIX');
        $this->assertSame(['NETFLIX', 'TV視聴'], ActivitySegment::orderBy('content')->pluck('content')->all());
    }

    public function test_週の行が遅延作成され_2回目以降は増えない(): void
    {
        $this->assertSame(0, Week::count());

        $this->save('2026-11-16', [$this->s('09:00', '10:00')])->assertOk();
        $this->save('2026-11-17', [$this->s('09:00', '10:00')])->assertOk();

        $this->assertSame(1, Week::count());
        $this->assertFalse(Week::firstOrFail()->is_confirmed);
        $this->assertSame('2026-11-16', Week::firstOrFail()->start_date->toDateString());
    }

    public function test_日をまたぐ睡眠は起きた日に数えられる(): void
    {
        $this->save('2026-11-18', [$this->s('00:00', '06:30', '睡眠', ['is_sleep' => true])])->assertOk();

        // 前の夜（11/17 の 23:00〜24:00）を保存すると、起きた日（11/18）に合計され、11/17 には数えない
        $this->save('2026-11-17', [$this->s('23:00', '24:00', '睡眠', ['is_sleep' => true])])->assertOk()
            ->assertJsonPath('data.sleep_hours', 0);
        $this->assertEquals(7.5, $this->withHeaders($this->spaHeaders())->getJson('/api/v1/weeks/2026-11-18')->json('data.days.2.sleep_hours'));
    }

    // ---- 重なり ----

    public function test_同じ時間帯に2つ重なる区間と隣り合う区間は保存できる(): void
    {
        $this->save('2026-11-16', [
            $this->s('19:00', '19:45', '食事'), $this->s('19:00', '20:30', 'TV'),
            $this->s('20:30', '21:00', '入浴'), // 隣り合う（20:30 で TV が終わる）
        ])->assertOk()->assertJsonCount(3, 'data.segments');
    }

    public function test_同じ時間帯に3つ重なると422で保存されない(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '散歩')])->assertOk();

        $this->save('2026-11-16', [$this->s('09:00', '10:00', 'A'), $this->s('09:30', '10:30', 'B'), $this->s('09:45', '10:15', 'C')])
            ->assertUnprocessable()
            ->assertJsonPath('errors.segments.0', '同じ時間帯に重ねられる行動は2つまでです。時間をずらすか、どちらかを削除してください。');

        // 保存されない（もとの内容が残る）
        $this->assertSame(['散歩'], ActivitySegment::pluck('content')->all());
    }

    public function test_3つ目が1枠だけ重なっても422(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', 'A'), $this->s('09:00', '10:00', 'B'), $this->s('09:45', '10:15', 'C')])
            ->assertUnprocessable()->assertJsonValidationErrors(['segments']);
    }

    // ---- 時刻・件数・内容 ----

    public function test_時刻の境界(): void
    {
        $this->save('2026-11-16', [$this->s('00:00', '00:15'), $this->s('23:45', '24:00', 'B')])->assertOk();
    }

    public function test_15分刻みでない時刻や範囲外の時刻は422(): void
    {
        foreach ([['09:10', '10:00'], ['09:00', '10:20'], ['24:00', '24:00'], ['09:00', '00:00'], ['09:00', '25:00'], ['9:00', '10:00'], ['09:00', '10:00:00'], ['23:60', '24:00']] as [$a, $b]) {
            $this->save('2026-11-16', [$this->s($a, $b)])->assertUnprocessable();
        }
        $this->assertSame(0, $this->rows());
    }

    public function test_終了が開始以前だと422(): void
    {
        $this->save('2026-11-16', [$this->s('10:00', '10:00')])->assertUnprocessable()->assertJsonValidationErrors(['segments.0.end']);
        $this->save('2026-11-16', [$this->s('10:00', '09:45')])->assertUnprocessable()->assertJsonValidationErrors(['segments.0.end']);
    }

    public function test_区間は192件まで可で193件は422(): void
    {
        $ok = [];
        for ($i = 0; $i < 96; $i++) {
            $ok[] = $this->s(sprintf('%02d:%02d', intdiv($i * 15, 60), ($i * 15) % 60), $i === 95 ? '24:00' : sprintf('%02d:%02d', intdiv(($i + 1) * 15, 60), (($i + 1) * 15) % 60), 'A'.$i);
        }
        $full = array_merge($ok, array_map(fn (array $s): array => ['content' => 'B'.$s['content']] + $s, $ok));
        $this->assertCount(192, $full);

        $this->save('2026-11-16', $full)->assertOk()->assertJsonCount(192, 'data.segments');
        $this->save('2026-11-17', array_merge($full, [$this->s('00:00', '00:15', 'X')]))->assertUnprocessable()->assertJsonValidationErrors(['segments']);
    }

    public function test_行動内容は100文字まで可で101文字と空は422(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', str_repeat('あ', 100))])->assertOk();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', str_repeat('😀', 100))])->assertOk();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', str_repeat('あ', 101))])->assertUnprocessable()
            ->assertJsonValidationErrors(['segments.0.content']);
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '')])->assertUnprocessable();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '   ')])->assertUnprocessable();
    }

    public function test_必須項目の欠落と型の誤りは500ではなく422(): void
    {
        $this->save('2026-11-16', null)->assertUnprocessable()->assertJsonValidationErrors(['segments']);
        $this->withHeaders($this->spaHeaders())->putJson('/api/v1/days/2026-11-16/activities', ['segments' => 'abc'])->assertUnprocessable();
        $this->save('2026-11-16', [['content' => 'A']])->assertUnprocessable();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', 'A', ['is_sleep' => 'yes'])])->assertUnprocessable();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', 'A', ['is_highlight' => ['x']])])->assertUnprocessable();
        $this->save('2026-11-16', ['x'])->assertUnprocessable();
    }

    // ---- 日付・確定・認証・分離 ----

    public function test_今週の最終日は可で_その翌日と今週より先は422(): void
    {
        $this->save('2026-11-22', [$this->s('09:00', '10:00')])->assertOk();

        $this->save('2026-11-23', [$this->s('09:00', '10:00')])->assertUnprocessable()
            ->assertJsonPath('errors.date.0', 'この日付はまだ入力できません。今週までの日付を指定してください。');
        $this->assertSame(1, $this->rows());
    }

    public function test_2000年1月1日は可で1999年12月31日と不正な日付は422(): void
    {
        $this->save('2000-01-01', [$this->s('09:00', '10:00')])->assertOk();
        $this->save('1999-12-31', [$this->s('09:00', '10:00')])->assertUnprocessable();
        foreach (['2026-02-30', 'abc', '2026-13-01'] as $bad) {
            $this->save($bad, [$this->s('09:00', '10:00')])->assertUnprocessable()->assertJsonValidationErrors(['date']);
        }
    }

    public function test_確定済みの週への保存は409で_d_bは変わらない(): void
    {
        $this->save('2026-11-10', [$this->s('09:00', '10:00', '散歩')])->assertOk();
        Week::where('user_id', $this->user->id)->firstOrFail()->forceFill(['is_confirmed' => true, 'confirmed_at' => '2026-11-16 08:00:00', 'weekly_reflection' => '確定'])->save();
        $before = ActivityPreset::where('label', '散歩')->value('use_count');

        $this->save('2026-11-10', [$this->s('09:00', '10:00', '新しい行動')])->assertStatus(409)
            ->assertJsonPath('message', 'この週は確定済みのため、変更できません。閲覧と印刷のみできます。');

        $this->assertSame(['散歩'], ActivitySegment::pluck('content')->all());
        $this->assertSame(0, ActivityPreset::where('label', '新しい行動')->count());
        $this->assertSame($before, ActivityPreset::where('label', '散歩')->value('use_count'));
        // 空の配列での全削除も、確定済みの週では拒否される
        $this->save('2026-11-10', [])->assertStatus(409);
        $this->assertSame(1, $this->rows());
    }

    public function test_確定済みの週でも別の週は保存できる(): void
    {
        Week::factory()->confirmed()->create(['user_id' => $this->user->id, 'start_date' => '2026-11-09']);

        $this->save('2026-11-16', [$this->s('09:00', '10:00')])->assertOk();
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->save('2026-11-16', [$this->s('09:00', '10:00')])->assertUnauthorized();
    }

    public function test_他の利用者の区間は読まれず変わらない(): void
    {
        $other = User::factory()->create();
        ActivitySegment::factory()->create(['user_id' => $other->id, 'record_date' => '2026-11-16', 'content' => '他人の行動']);
        Week::factory()->confirmed()->create(['user_id' => $other->id, 'start_date' => '2026-11-16']);

        // 他の利用者の週が確定済みでも、自分の保存には影響しない
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '自分の行動')])->assertOk();

        $this->assertSame(['他人の行動'], ActivitySegment::where('user_id', $other->id)->pluck('content')->all());
        $this->assertSame(['自分の行動'], ActivitySegment::where('user_id', $this->user->id)->pluck('content')->all());
    }

    // ---- 選択肢の学習 ----

    public function test_新しい行動内容は選択肢に追加され_利用回数1になる(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書')])->assertOk();

        $preset = ActivityPreset::where('user_id', $this->user->id)->where('label', '読書')->firstOrFail();
        $this->assertSame(1, $preset->use_count);
        $this->assertFalse($preset->is_sleep);
        $this->assertNotNull($preset->last_used_at);
        $this->assertSame(ActivityPreset::hashLabel('読書'), $preset->label_hash);
    }

    public function test_既存の選択肢は利用回数が加算され_最後に使った日時が更新される(): void
    {
        $this->today('2026-11-16 12:00:00');

        $this->save('2026-11-16', [$this->s('09:00', '10:00', '散歩')])->assertOk();
        $this->today('2026-11-17 09:30:00');
        $this->save('2026-11-17', [$this->s('09:00', '10:00', '散歩')])->assertOk();

        $preset = ActivityPreset::where('label', '散歩')->firstOrFail();
        $this->assertSame(2, $preset->use_count);
        $this->assertSame('2026-11-17 09:30:00', $preset->last_used_at->format('Y-m-d H:i:s'));
        $this->assertSame(1, ActivityPreset::where('label', '散歩')->count());
    }

    public function test_同じ日を再保存しても利用回数は増えない(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書')])->assertOk();
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書'), $this->s('11:00', '12:00', '読書')])->assertOk();
        $this->save('2026-11-16', [$this->s('13:00', '14:00', '読書')])->assertOk();

        $this->assertSame(1, ActivityPreset::where('label', '読書')->value('use_count'));
    }

    public function test_同じ内容が複数の区間や大文字小文字違いにあっても1回だけ数える(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', 'tv'), $this->s('11:00', '12:00', 'TV'), $this->s('13:00', '14:00', 'Tv')])->assertOk();

        $this->assertSame(1, ActivityPreset::where('user_id', $this->user->id)->where('label', 'TV')->value('use_count'));
        $this->assertSame(1, ActivityPreset::where('user_id', $this->user->id)->where('label', 'TV')->count());
    }

    public function test_学習で睡眠のフラグを持つ選択肢は作られない(): void
    {
        $this->save('2026-11-16', [$this->s('00:00', '07:00', '仮眠', ['is_sleep' => true])])->assertOk();

        $this->assertFalse(ActivityPreset::where('label', '仮眠')->firstOrFail()->is_sleep);
        $this->assertSame(1, ActivityPreset::where('user_id', $this->user->id)->where('is_sleep', true)->count());
    }

    public function test_保存後の選択肢の並びは睡眠が先頭で_利用回数の多い順(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書'), $this->s('10:00', '11:00', '読書2')])->assertOk();
        $this->save('2026-11-17', [$this->s('09:00', '10:00', '読書')])->assertOk();
        $this->save('2026-11-18', [$this->s('09:00', '10:00', '読書')])->assertOk();

        $labels = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->json('data.*.label');

        $this->assertSame('睡眠', $labels[0]);
        $this->assertSame('読書', $labels[1]);
    }

    public function test_他の利用者の選択肢は学習で変わらない(): void
    {
        $other = User::factory()->create();
        ActivityPreset::create(['user_id' => $other->id, 'label' => '読書', 'use_count' => 5]);

        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書')])->assertOk();

        $this->assertSame(5, ActivityPreset::where('user_id', $other->id)->value('use_count'));
        $this->assertSame(1, ActivityPreset::where('user_id', $this->user->id)->where('label', '読書')->value('use_count'));
    }

    public function test_途中で失敗すると区間も学習もロールバックされる(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '散歩')])->assertOk();
        ActivityPreset::creating(function (): void {
            throw new RuntimeException('学習に失敗');
        });

        $this->withoutExceptionHandling();
        try {
            $this->save('2026-11-16', [$this->s('11:00', '12:00', '新しい行動')]);
            $this->fail('RuntimeException が投げられるはず');
        } catch (RuntimeException) {
            // 期待どおり
        }

        $this->assertSame(['散歩'], ActivitySegment::pluck('content')->all());
        $this->assertSame(0, ActivityPreset::where('label', '新しい行動')->count());
    }

    public function test_保存した行動を選択肢から削除しても_記録は変わらない(): void
    {
        $this->save('2026-11-16', [$this->s('09:00', '10:00', '読書')])->assertOk();
        $preset = ActivityPreset::where('label', '読書')->firstOrFail();

        $this->withHeaders($this->spaHeaders())->deleteJson("/api/v1/activity-presets/{$preset->id}")->assertNoContent();

        $this->assertSame(['読書'], ActivitySegment::pluck('content')->all());
        // 削除した文言は、新しく現れたときに、新しい行として覚え直す
        $this->save('2026-11-17', [$this->s('09:00', '10:00', '読書')])->assertOk();
        $this->assertSame(1, ActivityPreset::where('label', '読書')->value('use_count'));
    }
}
