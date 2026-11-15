<?php

declare(strict_types=1);

namespace App\Services;

use App\Exceptions\WeekConfirmedException;
use App\Models\User;
use App\Models\Week;
use Carbon\CarbonInterface;
use Illuminate\Database\QueryException;

/**
 * 【新規作成】書き込みの前に、対象の週の weeks の行を（なければ作って）行ロックし、確定済みかを確認する共通の手順。
 * 設計: docs/design/tables/weeks.md の 3。**トランザクションの中で呼ぶ**こと。
 * R-02・R-03・R-04・R-06 と R-07 が同じ行をロックするため、確定と保存が同時に来ても、確定後の保存が紛れ込まない。
 */
class WeekLock
{
    public function __construct(private readonly WeekCalendar $calendar) {}

    /**
     * 日付を含む週の行をロックして返す。確定済みなら 409 の例外を投げる。
     *
     * @throws WeekConfirmedException
     */
    public function lockUnconfirmed(User $user, CarbonInterface $date): Week
    {
        $week = $this->lock($user, $this->calendar->weekContaining($this->calendar->settingsOf($user), $date)->start->toDateString());
        if ($week->is_confirmed) {
            throw new WeekConfirmedException;
        }

        return $week;
    }

    /**
     * 週の開始日の行を取得（なければ作成。同時に作られて UNIQUE 違反になったときは取得し直す）し、ロックして返す。
     */
    public function lock(User $user, string $start): Week
    {
        if (! Week::where('user_id', $user->id)->where('start_date', $start)->exists()) {
            try {
                Week::create(['user_id' => $user->id, 'start_date' => $start]);
            } catch (QueryException) {
                // 同時に作られた。次の取得で拾う
            }
        }

        return Week::where('user_id', $user->id)->where('start_date', $start)->lockForUpdate()->firstOrFail();
    }
}
