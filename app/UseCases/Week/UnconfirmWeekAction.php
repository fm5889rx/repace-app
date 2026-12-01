<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Exceptions\WeekNotConfirmedException;
use App\Exceptions\WeekUnconfirmBlockedException;
use App\Models\User;
use App\Models\Week;
use App\Services\WeekCalendar;
use App\Services\WeekLock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】R-10 週の確定の解除の業務操作。設計: docs/design/F-11_週の確定.md の 3・4。
 * 1つのトランザクションで、週の行をロックし、確定済みでなければ 409、
 * 開始曜日の変更履歴との整合性が崩れる週（次の週から開始曜日が切り替わる移行週）なら 422 で断る。
 * 問題がなければ is_confirmed=false・confirmed_at=null に戻す。目標・所感はそのまま残す（消さない）。
 * 解除したあとは、R-01 〜 R-06 が再び書き込める。解除した週は、所感があれば、もう一度確定できる（R-07）。
 */
class UnconfirmWeekAction
{
    public function __construct(private readonly WeekLock $lock, private readonly WeekCalendar $calendar) {}

    /**
     * 週の確定を解除する。
     *
     * @throws WeekNotConfirmedException 確定済みではない（409）
     * @throws WeekUnconfirmBlockedException 開始曜日の変更履歴との整合性が崩れる（422）
     */
    public function execute(User $user, CarbonImmutable $start): Week
    {
        return DB::transaction(function () use ($user, $start): Week {
            $week = $this->lock->lock($user, $start->toDateString());
            if (! $week->is_confirmed) {
                throw new WeekNotConfirmedException;
            }

            // 次の週から開始曜日が切り替わる週（移行週）は、週の終わりが切り替え日で決まるため、確定を解除させない
            $range = $this->calendar->weekContaining($this->calendar->settingsOf($user), $start);
            $nextDay = $range->end->addDay();
            if ($this->calendar->settingsOf($user)->contains(fn (array $s): bool => $s['from']->eq($nextDay))) {
                throw new WeekUnconfirmBlockedException;
            }

            $week->forceFill(['is_confirmed' => false, 'confirmed_at' => null])->save();

            return $week->refresh();
        });
    }
}
