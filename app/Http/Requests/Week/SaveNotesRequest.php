<?php

declare(strict_types=1);

namespace App\Http\Requests\Week;

use App\Rules\WeekStartDate;
use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】R-04 週の目標・所感の保存の入力検証。設計: docs/design/F-10_1週間の所感入力.md の 3。
 * 2項目はどちらも送る（未入力は null）。目標は40文字以内、所感は250文字以内（前後の空白を除去し、空なら null）。
 * {start_date} は、その日付を含む週の開始日に一致し、今日を含む週の開始日以前。
 */
class SaveNotesRequest extends FormRequest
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
            'weekly_goal' => ['present', 'nullable', 'string', 'max:40'],
            'weekly_reflection' => ['present', 'nullable', 'string', 'max:250'],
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
            'weekly_goal.present' => '今週の目標を送ってください（未入力は null）。',
            'weekly_goal.max' => '今週の目標は40文字以内で入力してください。',
            'weekly_reflection.present' => '今週の所感を送ってください（未入力は null）。',
            'weekly_reflection.max' => '今週の所感は250文字以内で入力してください。',
        ];
    }
}
