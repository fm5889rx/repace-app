<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\UseCases\Week\WeekView;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * 【新規作成】R-01 週の取得の JSON 整形（設計書 5.2）。
 * days は週の日数分。記録のない日は segments が空・sleep_hours が 0・summary が null。
 *
 * @property WeekView $resource
 */
class WeekResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $v = $this->resource;

        return [
            'start_date' => $v->range->start->toDateString(),
            'end_date' => $v->range->end->toDateString(),
            'week_start_day' => $v->range->weekStartDay,
            'weekly_goal' => $v->week?->weekly_goal,
            'weekly_reflection' => $v->week?->weekly_reflection,
            'is_confirmed' => $v->week?->is_confirmed ?? false,
            'confirmed_at' => $v->week?->confirmed_at?->toIso8601String(),
            'days' => array_map(function ($date) use ($v): array {
                $key = $date->toDateString();
                $summary = $v->summaries->get($key);

                return [
                    'date' => $key,
                    'segments' => ActivitySegmentResource::collection($v->segments->get($key, collect()))->resolve(),
                    'sleep_hours' => round(($v->sleepMinutes[$key] ?? 0) / 60, 1),
                    'summary' => $summary === null ? null : [
                        'morning_mood' => $summary->morning_mood,
                        'fatigue' => $summary->fatigue,
                        'day_mood' => $summary->day_mood,
                        'breakfast' => $summary->breakfast,
                        'lunch' => $summary->lunch,
                        'snack' => $summary->snack,
                        'dinner' => $summary->dinner,
                        'alcohol' => $summary->alcohol,
                        'diary' => $summary->diary,
                    ],
                ];
            }, $v->range->days()),
        ];
    }
}
