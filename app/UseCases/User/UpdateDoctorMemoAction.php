<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Models\User;

/**
 * 【新規作成】A-06 診察メモの保存の業務操作。設計: docs/design/F-12_診察メモ.md の 3。
 * 前後の空白を除いて保存し、空は null（消去）。週・確定には影響されない。内容はログに出さない。
 */
class UpdateDoctorMemoAction
{
    /**
     * 診察メモを更新して返す。
     */
    public function execute(User $user, ?string $memo): User
    {
        $memo = $memo === null ? null : trim($memo);
        $user->doctor_memo = $memo === '' ? null : $memo;
        $user->save();

        return $user;
    }
}
