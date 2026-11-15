<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\WeekFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 【新規作成】週ごとの目標・所感と、週の確定の状態。
 * 設計: docs/design/tables/weeks.md
 * is_confirmed・confirmed_at は一括代入の対象にしない（週の確定 R-07 の Action だけが両方を同時に設定する）。
 * weekly_goal・weekly_reflection は NEXT で 'encrypted' キャストにする（共通方針 8）。
 */
#[Fillable(['user_id', 'start_date', 'weekly_goal', 'weekly_reflection'])]
class Week extends Model
{
    /** @use HasFactory<WeekFactory> */
    use HasFactory, HasUlids;

    /**
     * 属性のキャスト。
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'is_confirmed' => 'boolean',
            'confirmed_at' => 'datetime',
        ];
    }

    /**
     * この週の持ち主。
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
