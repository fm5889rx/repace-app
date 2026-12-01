<?php

declare(strict_types=1);

namespace Tests\Feature\UseCases;

use App\Models\ActivityPreset;
use App\Models\User;
use App\UseCases\ActivityPreset\StorePresetAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * 【新規作成】P-01 選択肢の追加（StorePresetAction）の Feature テスト。
 * FormRequest の検査をすり抜けた同時追加（UNIQUE 制約の衝突）を、500 にせず 422 の検証エラーにすることを確かめる。
 */
class StorePresetActionTest extends TestCase
{
    use RefreshDatabase;

    public function test_新しい選択肢は利用回数0で作られる(): void
    {
        $user = User::factory()->create();

        $preset = (new StorePresetAction)->execute($user, '散歩');

        $this->assertSame('散歩', $preset->label);
        $this->assertFalse($preset->is_sleep);
        $this->assertSame(0, $preset->use_count);
    }

    public function test_同じ文言がすでにあれば検証エラーになり増えない(): void
    {
        $user = User::factory()->create();
        ActivityPreset::create(['user_id' => $user->id, 'label' => '散歩']);

        try {
            (new StorePresetAction)->execute($user, '散歩');
            $this->fail('ValidationException が投げられるはず');
        } catch (ValidationException $e) {
            $this->assertSame(['この行動はすでに選択肢にあります。'], $e->errors()['label']);
        }

        $this->assertSame(1, ActivityPreset::where('user_id', $user->id)->count());
    }

    public function test_別の利用者が同じ文言を持っていても追加できる(): void
    {
        $other = User::factory()->create();
        ActivityPreset::create(['user_id' => $other->id, 'label' => '散歩']);
        $user = User::factory()->create();

        $this->assertSame('散歩', (new StorePresetAction)->execute($user, '散歩')->label);
    }
}
