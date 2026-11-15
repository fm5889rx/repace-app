<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\ActivityPreset;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * 【新規作成】ActivityPreset のテスト用ファクトリ。label_hash は、モデルが保存時に計算する。
 *
 * @extends Factory<ActivityPreset>
 */
class ActivityPresetFactory extends Factory
{
    /**
     * 既定の状態（同じ利用者に重ならないよう、連番の文言にする）。
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'label' => '行動'.fake()->unique()->numberBetween(1, 99999),
            'is_sleep' => false,
            'use_count' => 0,
            'last_used_at' => null,
        ];
    }
}
