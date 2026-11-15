<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Models\User;
use App\Services\WeekLock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】R-04 週の目標・所感の保存の業務操作。設計: docs/design/F-10_1週間の所感入力.md の 3・4。
 * 週の行をロックして確定済みなら 409。2項目をこの内容で置き換える（前後の空白を除去し、空は null）。
 */
class SaveNotesAction
{
    public function __construct(private readonly WeekLock $lock) {}

    /**
     * 目標・所感を保存し、保存後の値を返す。
     *
     * @param  array{weekly_goal: ?string, weekly_reflection: ?string}  $notes
     * @return array{start_date: string, weekly_goal: ?string, weekly_reflection: ?string}
     */
    public function execute(User $user, CarbonImmutable $start, array $notes): array
    {
        return DB::transaction(function () use ($user, $start, $notes): array {
            $week = $this->lock->lockUnconfirmed($user, $start); // 確定済みなら 409

            $week->weekly_goal = $this->clean($notes['weekly_goal']);
            $week->weekly_reflection = $this->clean($notes['weekly_reflection']);
            $week->save();

            return ['start_date' => $start->toDateString(), 'weekly_goal' => $week->weekly_goal, 'weekly_reflection' => $week->weekly_reflection];
        });
    }

    /**
     * 前後の空白を除き、空なら null にする。
     */
    private function clean(?string $value): ?string
    {
        $value = $value === null ? null : trim($value);

        return $value === '' ? null : $value;
    }
}
