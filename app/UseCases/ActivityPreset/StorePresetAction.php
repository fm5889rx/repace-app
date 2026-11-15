<?php

declare(strict_types=1);

namespace App\UseCases\ActivityPreset;

use App\Models\ActivityPreset;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】P-01 選択肢の追加の業務操作（手動で追加。利用回数0・is_sleep=false）。
 * 検証の後に、同時に同じ文言が追加されて UNIQUE（user_id, label_hash）に衝突したときは、500 にせず 422 にする。
 */
class StorePresetAction
{
    /**
     * 選択肢を作る。
     *
     * @throws ValidationException 同じ文言がすでにある（同時追加の競合）
     */
    public function execute(User $user, string $label): ActivityPreset
    {
        try {
            return ActivityPreset::create(['user_id' => $user->id, 'label' => $label, 'is_sleep' => false, 'use_count' => 0])->refresh();
        } catch (QueryException) {
            throw ValidationException::withMessages(['label' => ['この行動はすでに選択肢にあります。']]);
        }
    }
}
