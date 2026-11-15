<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * 【変更】週の区切りの計算（週開始曜日の履歴から、日付ごとの開始曜日・週の範囲を求める）。
 * 設計: docs/design/tables/week_start_settings.md の 3、設計書 5.2（週の求め方）。
 * 履歴は利用者ごとに1回だけ取得（effective_from の昇順）し、メモリ上で計算する。
 * 日付 X を含む週: X に有効な設定（effective_from ≦ X の最大の行）の曜日 w から、
 *   開始日 = max(X − ((X の曜日 − w + 7) % 7) 日, その行の effective_from)
 *   終了日 = min(開始日 + 6 日, 次の設定の effective_from − 1 日)
 * 過去の週は当時の設定で計算されるため、あとから設定を変えても変わらない。
 */
class WeekCalendar
{
    /** 履歴の行がないときの開始曜日（月曜）と、その適用開始日。 */
    private const DEFAULT_DAY = 1;

    private const DEFAULT_FROM = '2000-01-01';

    /** API が扱う日付の範囲（設計書 5.2・weeks.md の 4）。 */
    public const MIN_DATE = '2000-01-01';

    public const MAX_DATE = '2100-12-31';

    /**
     * 今日（Asia/Tokyo）の日付。
     */
    public function today(): CarbonImmutable
    {
        return CarbonImmutable::today('Asia/Tokyo');
    }

    /**
     * 利用者の週開始曜日の履歴を、effective_from の昇順で1回だけ取得する。
     *
     * @return Collection<int, array{from: CarbonImmutable, day: int}>
     */
    public function settingsOf(User $user): Collection
    {
        return $user->weekStartSettings()
            ->orderBy('effective_from')
            ->get(['week_start_day', 'effective_from'])
            ->map(fn ($s): array => [
                'from' => CarbonImmutable::parse($s->effective_from->toDateString()),
                'day' => (int) $s->week_start_day,
            ])
            ->values();
    }

    /**
     * 日付 X を含む週の範囲を返す。
     *
     * @param  Collection<int, array{from: CarbonImmutable, day: int}>  $settings
     */
    public function weekContaining(Collection $settings, CarbonInterface $date): WeekRange
    {
        $x = CarbonImmutable::parse($date->toDateString());

        $applied = $settings->last(fn (array $s): bool => $s['from']->lte($x))
            ?? ['from' => CarbonImmutable::parse(self::DEFAULT_FROM), 'day' => self::DEFAULT_DAY];
        $next = $settings->first(fn (array $s): bool => $s['from']->gt($x));

        $offset = ($x->dayOfWeek - $applied['day'] + 7) % 7;
        $start = $x->subDays($offset);
        if ($start->lt($applied['from'])) {
            $start = $applied['from'];
        }

        $end = $start->addDays(6);
        if ($next !== null && $end->gte($next['from'])) {
            $end = $next['from']->subDay();
        }

        return new WeekRange($start, $end, $applied['day']);
    }

    /**
     * 指定した日（既定は今日）に有効な開始曜日（0=日〜6=土）。A-01・A-02・A-04 の week_start_day に使う。
     */
    public function weekStartDayOn(User $user, ?CarbonInterface $date = null): int
    {
        $x = $date ?? $this->today();
        $settings = $this->settingsOf($user);

        return $settings->last(fn (array $s): bool => $s['from']->lte(CarbonImmutable::parse($x->toDateString())))['day']
            ?? self::DEFAULT_DAY;
    }

    /**
     * 書き込み・表示できる最後の日（今日を含む週の最終日）。それより先は 422（weeks.md の 4）。
     *
     * @param  Collection<int, array{from: CarbonImmutable, day: int}>  $settings
     */
    public function lastAllowedDate(Collection $settings): CarbonImmutable
    {
        return $this->weekContaining($settings, $this->today())->end;
    }
}
