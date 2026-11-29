<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Exceptions\WeekAlreadyConfirmedException;
use App\Models\User;
use App\Models\Week;
use App\Services\WeekLock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】R-07 週の確定の業務操作。設計: docs/design/F-11_週の確定.md の 3・4。
 * 1つのトランザクションで、週の行を（なければ作って）ロックし、すでに確定済みなら 409、
 * 目標・所感を保存して is_confirmed=true・confirmed_at（Asia/Tokyo の現在時刻）を同時に設定する。
 * 確定後は変更できない（解除は R-10 の UnconfirmWeekAction だけ）。is_confirmed=true・confirmed_at を設定するのは、この Action だけ。
 * （週の最終日以降かの検証は FormRequest。労いメッセージは別の R-09 で作るので、確定は外部サービスに依存しない。）
 */
class ConfirmWeekAction
{
    public function __construct(private readonly WeekLock $lock) {}

    /**
     * 週を確定する。目標は、送られたときだけ保存する（送らなければ保存済みのまま）。
     *
     * @param  array{weekly_goal?: ?string, weekly_reflection: string}  $input
     *
     * @throws WeekAlreadyConfirmedException すでに確定済み（409）
     */
    public function execute(User $user, CarbonImmutable $start, array $input): Week
    {
        return DB::transaction(function () use ($user, $start, $input): Week {
            $week = $this->lock->lock($user, $start->toDateString());
            if ($week->is_confirmed) {
                throw new WeekAlreadyConfirmedException;
            }

            if (array_key_exists('weekly_goal', $input)) {
                $goal = $input['weekly_goal'] === null ? null : trim($input['weekly_goal']);
                $week->weekly_goal = $goal === '' ? null : $goal;
            }
            $week->weekly_reflection = trim($input['weekly_reflection']);
            $week->forceFill(['is_confirmed' => true, 'confirmed_at' => now('Asia/Tokyo')])->save();

            return $week->refresh();
        });
    }
}
