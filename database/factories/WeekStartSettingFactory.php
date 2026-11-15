<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\User;
use App\Models\WeekStartSetting;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * 【新規作成】WeekStartSetting のテスト用ファクトリ。既定は、登録時と同じ「月曜始まり・2000-01-01 から」。
 *
 * @extends Factory<WeekStartSetting>
 */
class WeekStartSettingFactory extends Factory
{
    /**
     * 既定の状態。
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'week_start_day' => 1,
            'effective_from' => '2000-01-01',
        ];
    }
}
