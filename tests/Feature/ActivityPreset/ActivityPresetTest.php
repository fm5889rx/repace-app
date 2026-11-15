<?php

declare(strict_types=1);

namespace Tests\Feature\ActivityPreset;

use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * 【新規作成】R-05 選択肢の一覧・P-01 追加・P-02 削除の Feature テスト。
 * docs/design/F-03_24時間行動記録入力.md の 3、tables/activity_presets.md。
 * 睡眠の削除の 422、他人の選択肢の 404、重複・文字数の 422 などの異常系を重視する。
 */
class ActivityPresetTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->signIn();
        foreach (ActivityPreset::INITIAL_LABELS as $label) {
            ActivityPreset::create(['user_id' => $this->user->id, 'label' => $label, 'is_sleep' => $label === '睡眠']);
        }
    }

    private function add(mixed $label): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->postJson('/api/v1/activity-presets', ['label' => $label]);
    }

    private function remove(string $id): TestResponse
    {
        return $this->withHeaders($this->spaHeaders())->deleteJson("/api/v1/activity-presets/{$id}");
    }

    // ---- R-05 ----

    public function test_一覧は登録直後の順で返る(): void
    {
        $json = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->assertOk()->json('data');

        $this->assertSame(ActivityPreset::INITIAL_LABELS, array_column($json, 'label'));
        $this->assertSame(['id', 'label', 'is_sleep', 'use_count'], array_keys($json[0]));
        $this->assertTrue($json[0]['is_sleep']);
        $this->assertSame(0, $json[1]['use_count']);
    }

    public function test_睡眠が先頭で_残りは利用回数の多い順_同じなら最近使った順(): void
    {
        ActivityPreset::where('label', '散歩')->update(['use_count' => 9, 'last_used_at' => '2026-11-06 15:00:00']);
        ActivityPreset::where('label', '食事')->update(['use_count' => 5, 'last_used_at' => '2026-11-04 12:00:00']);
        ActivityPreset::where('label', 'TV')->update(['use_count' => 5, 'last_used_at' => '2026-11-05 21:00:00']);
        ActivityPreset::where('label', '睡眠')->update(['use_count' => 0]);

        $labels = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->json('data.*.label');

        $this->assertSame(['睡眠', '散歩', 'TV', '食事'], array_slice($labels, 0, 4));
    }

    public function test_他の利用者の選択肢は一覧に出ない(): void
    {
        ActivityPreset::create(['user_id' => User::factory()->create()->id, 'label' => '他人の行動']);

        $labels = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->json('data.*.label');

        $this->assertNotContains('他人の行動', $labels);
    }

    public function test_未ログインは401(): void
    {
        auth('web')->logout();

        $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->assertUnauthorized();
        $this->add('読書')->assertUnauthorized();
        $this->remove('x')->assertUnauthorized();
    }

    // ---- P-01 ----

    public function test_追加すると利用回数0で作られ_使われた行動の下に並ぶ(): void
    {
        ActivityPreset::where('label', '散歩')->update(['use_count' => 3]);

        $this->add('読書')->assertCreated()
            ->assertJsonPath('data.label', '読書')->assertJsonPath('data.is_sleep', false)->assertJsonPath('data.use_count', 0);

        $labels = $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->json('data.*.label');
        $this->assertSame('散歩', $labels[1]);
        $this->assertSame('読書', end($labels));
    }

    public function test_英字は大文字にそろい_前後の空白は除かれる(): void
    {
        $this->add('  netflix ')->assertCreated()->assertJsonPath('data.label', 'NETFLIX');
        $this->assertSame(ActivityPreset::hashLabel('NETFLIX'), ActivityPreset::where('label', 'NETFLIX')->value('label_hash'));
    }

    public function test_大文字小文字などの違いを含め_同じ文言はすでにあると422(): void
    {
        $this->add('tv')->assertUnprocessable()->assertJsonPath('errors.label.0', 'この行動はすでに選択肢にあります。');
        $this->add(' TV ')->assertUnprocessable();
        $this->add('睡眠')->assertUnprocessable();
        $this->assertSame(1, ActivityPreset::where('user_id', $this->user->id)->where('label', 'TV')->count());
    }

    public function test_別の利用者なら同じ文言を追加できる(): void
    {
        ActivityPreset::create(['user_id' => User::factory()->create()->id, 'label' => '読書']);

        $this->add('読書')->assertCreated();
    }

    public function test_行動名は100文字まで可で101文字と空は422(): void
    {
        $this->add(str_repeat('あ', 100))->assertCreated();
        $this->add(str_repeat('😀', 100))->assertCreated();
        $this->add(str_repeat('い', 101))->assertUnprocessable()->assertJsonValidationErrors(['label']);
        $this->add('')->assertUnprocessable();
        $this->add('   ')->assertUnprocessable();
        $this->add(null)->assertUnprocessable();
        $this->add(['x'])->assertUnprocessable();
    }

    // ---- P-02 ----

    public function test_削除すると物理削除され_記録済みの区間は変わらない(): void
    {
        $preset = ActivityPreset::where('label', '散歩')->firstOrFail();
        ActivitySegment::factory()->create(['user_id' => $this->user->id, 'record_date' => '2026-11-10', 'content' => '散歩']);

        $this->remove($preset->id)->assertNoContent();

        $this->assertDatabaseMissing('activity_presets', ['id' => $preset->id]);
        $this->assertSame(1, ActivitySegment::where('content', '散歩')->count());
        $this->assertNotContains('散歩', $this->withHeaders($this->spaHeaders())->getJson('/api/v1/activity-presets')->json('data.*.label'));
    }

    public function test_睡眠は削除できず422で行は残る(): void
    {
        $sleep = ActivityPreset::where('is_sleep', true)->firstOrFail();

        $this->remove($sleep->id)->assertUnprocessable()->assertJsonPath('errors.id.0', '睡眠は削除できません。');

        $this->assertDatabaseHas('activity_presets', ['id' => $sleep->id]);
    }

    public function test_他の利用者の選択肢と存在しないidは404で変わらない(): void
    {
        $others = ActivityPreset::create(['user_id' => User::factory()->create()->id, 'label' => '他人の行動']);

        $this->remove($others->id)->assertNotFound()->assertJsonPath('message', '見つかりませんでした。');
        $this->remove('01zzzzzzzzzzzzzzzzzzzzzzzz')->assertNotFound();
        $this->remove('not-an-id')->assertNotFound();

        $this->assertDatabaseHas('activity_presets', ['id' => $others->id]);
    }

    public function test_削除した文言は_再び追加できる(): void
    {
        $preset = ActivityPreset::where('label', '散歩')->firstOrFail();
        $this->remove($preset->id)->assertNoContent();

        $this->add('散歩')->assertCreated();
    }
}
