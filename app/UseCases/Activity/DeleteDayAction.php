<?php

declare(strict_types=1);

namespace App\UseCases\Activity;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Services\WeekLock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】R-06 日の削除の業務操作。その日の行動の区間と日次サマリーを、同じトランザクションで物理削除する。
 * 設計: docs/design/F-03 の 3。確定済みの週は 409（R-02 と同じ。週の行をロックして確認する）。
 * 選択肢の利用回数は減らさない（学習の回数は減らさない設計）。
 */
class DeleteDayAction
{
    public function __construct(private readonly WeekLock $lock) {}

    /**
     * その日の区間とサマリーを削除する。
     */
    public function execute(User $user, CarbonImmutable $date): void
    {
        DB::transaction(function () use ($user, $date): void {
            $this->lock->lockUnconfirmed($user, $date); // 確定済みなら 409

            ActivitySegment::where('user_id', $user->id)->where('record_date', $date->toDateString())->delete();
            DailySummary::where('user_id', $user->id)->where('record_date', $date->toDateString())->delete();
        });
    }
}
