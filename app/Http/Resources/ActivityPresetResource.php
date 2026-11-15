<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\ActivityPreset;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * 【新規作成】行動の選択肢の JSON 整形（R-05・P-01）。
 *
 * @mixin ActivityPreset
 */
class ActivityPresetResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'label' => $this->label,
            'is_sleep' => $this->is_sleep,
            'use_count' => $this->use_count,
        ];
    }
}
