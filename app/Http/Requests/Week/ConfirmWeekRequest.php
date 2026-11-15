<?php

declare(strict_types=1);

namespace App\Http\Requests\Week;

use App\Rules\WeekStartDate;
use App\Services\WeekCalendar;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * 【新規作成】R-07 週の確定の入力検証。設計: docs/design/F-11_週の確定.md の 3。
 * 所感は必須（空は不可。250文字以内）、目標は任意（送らなければ保存済みの目標のまま。40文字以内）。
 * {start_date} は週の開始日に一致し、**週の最終日以降（今日 Asia/Tokyo が終了日以降）**であること（週の途中は 422）。
 */
class ConfirmWeekRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分の週だけを確定する。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * パスの開始日を検証の対象にする。
     */
    protected function prepareForValidation(): void
    {
        $this->merge(['start_date' => $this->route('start_date')]);
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'start_date' => ['bail', 'required', 'date_format:Y-m-d', new WeekStartDate($this->user())],
            'weekly_goal' => ['sometimes', 'nullable', 'string', 'max:40'],
            'weekly_reflection' => ['required', 'string', 'max:250'],
        ];
    }

    /**
     * 週の最終日より前（週の途中）は確定できない。
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $calendar = app(WeekCalendar::class);
            $week = $calendar->weekContaining($calendar->settingsOf($this->user()), CarbonImmutable::parse((string) $this->input('start_date')));
            if ($calendar->today()->lt($week->end)) {
                $validator->errors()->add('start_date', '週の最終日（'.$week->end->format('n/j').'）から完成できます。');
            }
        }];
    }

    /**
     * メッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'start_date.date_format' => '日付は YYYY-MM-DD の形式で指定してください。',
            'weekly_goal.max' => '今週の目標は40文字以内で入力してください。',
            'weekly_reflection.required' => '今週の所感は必須項目です。',
            'weekly_reflection.max' => '今週の所感は250文字以内で入力してください。',
        ];
    }
}
