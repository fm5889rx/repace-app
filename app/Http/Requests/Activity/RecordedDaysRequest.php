<?php

declare(strict_types=1);

namespace App\Http\Requests\Activity;

use App\Services\WeekCalendar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * 【新規作成】R-08 行動がある日の一覧の入力検証（クエリの month=YYYY-MM）。設計: docs/design/F-13 の 3。
 * month は、2000-01 以上、今日を含む週の最終日が属する月まで。
 */
class RecordedDaysRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分のデータだけを返す。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return ['month' => ['required', 'string', 'date_format:Y-m']];
    }

    /**
     * 範囲（2000-01 〜 今日を含む週の最終日の月）の検査。
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $calendar = app(WeekCalendar::class);
            $last = $calendar->lastAllowedDate($calendar->settingsOf($this->user()))->format('Y-m');
            $month = (string) $this->query('month');
            if ($month < substr(WeekCalendar::MIN_DATE, 0, 7) || $month > $last) {
                $validator->errors()->add('month', '月は2000-01から、今週を含む月までを指定してください。');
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
            'month.required' => '月は必須項目です。',
            'month.date_format' => '月は YYYY-MM の形式で指定してください。',
        ];
    }
}
