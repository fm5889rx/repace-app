<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\WeekStartSettingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 【新規作成】週開始曜日の変更の履歴（1行 = 「この日以降の週は、この曜日で始まる」）。
 * 設計: docs/design/tables/week_start_settings.md
 * 曜日は 0=日〜6=土。登録時の行は effective_from=2000-01-01。
 */
#[Fillable(['user_id', 'week_start_day', 'effective_from'])]
class WeekStartSetting extends Model
{
    /** @use HasFactory<WeekStartSettingFactory> */
    use HasFactory, HasUlids;

    /**
     * 属性のキャスト。
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'week_start_day' => 'integer',
            'effective_from' => 'date:Y-m-d',
        ];
    }

    /**
     * この設定の持ち主。
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
