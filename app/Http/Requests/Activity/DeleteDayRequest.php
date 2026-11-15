<?php

declare(strict_types=1);

namespace App\Http\Requests\Activity;

use App\Rules\AllowedDate;
use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】R-06 日の削除の入力検証（パスの {date}）。設計: docs/design/F-03 の 3。
 * {date} は、2000-01-01 以上、今日を含む週の最終日以下（R-02 と同じ）。
 */
class DeleteDayRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分のデータだけを削除する。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * パスの日付を検証の対象にする。
     */
    protected function prepareForValidation(): void
    {
        $this->merge(['date' => $this->route('date')]);
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'date' => [
                'bail',
                'required',
                'date_format:Y-m-d',
                new AllowedDate($this->user(), 'この日付はまだ入力できません。今週までの日付を指定してください。'),
            ],
        ];
    }

    /**
     * メッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['date.date_format' => '日付は YYYY-MM-DD の形式で指定してください。'];
    }
}
