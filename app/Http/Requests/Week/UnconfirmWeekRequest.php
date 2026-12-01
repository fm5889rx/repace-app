<?php

declare(strict_types=1);

namespace App\Http\Requests\Week;

use App\Rules\WeekStartDate;
use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】R-10 週の確定の解除の入力検証。設計: docs/design/F-11_週の確定.md の 3。
 * 入力は {start_date} だけ。週の開始日に一致する日付であること（週の途中の日付・不正な形式は 422）。
 */
class UnconfirmWeekRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分の週だけを扱う。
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
        ];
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
        ];
    }
}
