<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\DailySummaryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 【新規作成】日次サマリー（朝の気分・疲労感・1日の気分、食事5項目、日記）。
 * 設計: docs/design/tables/daily_summaries.md
 * 9つの値がすべて NULL になった行は残さない（保存の Action が削除する）。
 * 食事5項目と日記は NEXT で 'encrypted' キャストにする（共通方針 8）。
 */
#[Fillable([
    'user_id', 'record_date', 'morning_mood', 'fatigue', 'day_mood',
    'breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary',
])]
class DailySummary extends Model
{
    /** @use HasFactory<DailySummaryFactory> */
    use HasFactory, HasUlids;

    /**
     * 属性のキャスト。
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'record_date' => 'date:Y-m-d',
            'morning_mood' => 'integer',
            'fatigue' => 'integer',
            'day_mood' => 'integer',
        ];
    }

    /**
     * このサマリーの持ち主。
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
