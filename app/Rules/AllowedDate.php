<?php

declare(strict_types=1);

namespace App\Rules;

use App\Models\User;
use App\Services\WeekCalendar;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * 【新規作成】API が扱える日付か（2000-01-01 以上、今日（Asia/Tokyo）を含む週の最終日以下）を検査する。
 * 設計: docs/design/tables/weeks.md の 4。形式（YYYY-MM-DD の実在する日付）は、別のルール（date_format）で先に検査する。
 */
class AllowedDate implements ValidationRule
{
    /**
     * @param  string  $tooLateMessage  今週より先の日付のときのメッセージ（表示は「まだ表示できません」、書き込みは「まだ入力できません」）
     */
    public function __construct(private readonly User $user, private readonly string $tooLateMessage) {}

    /**
     * 範囲外ならエラーにする。
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        // 形式（実在する日付）の検査は date_format の役目。ここでは、実在する日付のときだけ範囲を検査する
        $parsed = is_string($value) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
        if ($parsed === false || $parsed->format('Y-m-d') !== $value) {
            return;
        }

        if ($value < WeekCalendar::MIN_DATE) {
            $fail('日付は2000-01-01以降を指定してください。');

            return;
        }

        $calendar = app(WeekCalendar::class);
        $last = $calendar->lastAllowedDate($calendar->settingsOf($this->user));
        if (CarbonImmutable::parse($value)->gt($last)) {
            $fail($this->tooLateMessage);
        }
    }
}
