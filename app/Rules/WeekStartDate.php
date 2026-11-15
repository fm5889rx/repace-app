<?php

declare(strict_types=1);

namespace App\Rules;

use App\Models\User;
use App\Services\WeekCalendar;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * 【新規作成】週の開始日として妥当かを検査する（R-04・R-07・R-09 のパスの {start_date}）。
 * 設計: docs/design/F-10・F-11 の 3、tables/weeks.md の 4。
 * 2000-01-01 以上で、その日付を含む週（週開始曜日の履歴から計算）の開始日と一致し、
 * 今日（Asia/Tokyo）を含む週の開始日以前であること（今週より先の週は 422）。
 * 形式（実在する YYYY-MM-DD）は、別のルール（date_format）で先に検査する。
 */
class WeekStartDate implements ValidationRule
{
    public function __construct(private readonly User $user) {}

    /**
     * 週の開始日でなければエラーにする。
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $parsed = is_string($value) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
        if ($parsed === false || $parsed->format('Y-m-d') !== $value) {
            return;
        }

        if ($value < WeekCalendar::MIN_DATE) {
            $fail('日付は2000-01-01以降を指定してください。');

            return;
        }

        $calendar = app(WeekCalendar::class);
        $settings = $calendar->settingsOf($this->user);
        $week = $calendar->weekContaining($settings, CarbonImmutable::parse($value));

        if ($week->start->toDateString() !== $value) {
            $fail('指定した日付は、週の開始日ではありません。');

            return;
        }

        if ($week->start->gt($calendar->weekContaining($settings, $calendar->today())->start)) {
            $fail('この週はまだ入力できません。今週までの週を指定してください。');
        }
    }
}
