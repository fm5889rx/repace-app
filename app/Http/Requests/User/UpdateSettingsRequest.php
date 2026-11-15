<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】S-01 週開始曜日の設定の入力検証。設計: docs/design/F-09_週開始曜日設定.md の 3。
 * week_start_date は必須。YYYY-MM-DD の実在する日付で、2000-01-01〜2100-12-31。
 * P（まだ確定していない現在進行中の最新の週の初日）より前かどうかは、Action が検査する（422 と code）。
 */
class UpdateSettingsRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。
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
        return ['week_start_date' => ['bail', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:2100-12-31']];
    }

    /**
     * メッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'week_start_date.required' => '週の開始日は必須項目です。',
            'week_start_date.date_format' => '週の開始日は YYYY-MM-DD の形式で指定してください。',
            'week_start_date.after_or_equal' => '週の開始日は2000-01-01から2100-12-31までを指定してください。',
            'week_start_date.before_or_equal' => '週の開始日は2000-01-01から2100-12-31までを指定してください。',
        ];
    }
}
