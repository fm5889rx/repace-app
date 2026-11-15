<?php

declare(strict_types=1);

namespace App\Services;

use Carbon\CarbonImmutable;

/**
 * 【新規作成】1つの週の範囲（開始日・終了日・その週の開始曜日）。
 * 開始曜日を切り替える直前の1週だけは、7日より短くなる（切り替え日の前日まで）。
 */
final readonly class WeekRange
{
    public function __construct(
        public CarbonImmutable $start,
        public CarbonImmutable $end,
        public int $weekStartDay,
    ) {}

    /**
     * 週に含まれる日付（開始日から終了日まで）。
     *
     * @return list<CarbonImmutable>
     */
    public function days(): array
    {
        $days = [];
        for ($d = $this->start; $d->lte($this->end); $d = $d->addDay()) {
            $days[] = $d;
        }

        return $days;
    }
}
