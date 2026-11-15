<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\ActivitySegmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 【新規作成】行動の区間（15分単位。時刻は「その日の0時からの分」の整数で、24:00 は 1440）。
 * 設計: docs/design/tables/activity_segments.md
 * content は NEXT で 'encrypted' キャストにする（共通方針 8）。
 */
#[Fillable(['user_id', 'record_date', 'start_minute', 'end_minute', 'content', 'is_sleep', 'is_highlight'])]
class ActivitySegment extends Model
{
    /** @use HasFactory<ActivitySegmentFactory> */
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
            'start_minute' => 'integer',
            'end_minute' => 'integer',
            'is_sleep' => 'boolean',
            'is_highlight' => 'boolean',
        ];
    }

    /**
     * この区間の持ち主。
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
