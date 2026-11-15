<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\ActivitySegment;
use App\Services\ClockMinutes;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * 【新規作成】行動の区間の JSON 整形。時刻は "HH:MM"（15分刻み、終了は "24:00" まで）。
 *
 * @mixin ActivitySegment
 */
class ActivitySegmentResource extends JsonResource
{
    public static $wrap = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'start' => ClockMinutes::toHm($this->start_minute),
            'end' => ClockMinutes::toHm($this->end_minute),
            'content' => $this->content,
            'is_sleep' => $this->is_sleep,
            'is_highlight' => $this->is_highlight,
        ];
    }
}
