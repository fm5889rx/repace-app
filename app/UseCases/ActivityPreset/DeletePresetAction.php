<?php

declare(strict_types=1);

namespace App\UseCases\ActivityPreset;

use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】P-02 選択肢の削除の業務操作（物理削除）。他人の選択肢・存在しない id は 404（存在の有無を漏らさない）。
 * 睡眠（is_sleep が true）は削除できず 422。すでに記録された区間の内容は変わらない（区間は内容を文字列で持つ）。
 */
class DeletePresetAction
{
    /**
     * 選択肢を削除する。
     *
     * @throws ValidationException 睡眠の選択肢（422）
     */
    public function execute(User $user, string $id): void
    {
        $preset = $user->activityPresets()->whereKey($id)->firstOrFail();

        if ($preset->is_sleep) {
            throw ValidationException::withMessages(['id' => ['睡眠は削除できません。']]);
        }

        $preset->delete();
    }
}
