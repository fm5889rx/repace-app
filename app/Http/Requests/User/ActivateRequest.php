<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】A-05 アクティベーション（招待コード）の入力検証。設計: docs/design/PDF出力のアクティベーション.md の 5。
 * invite_code は必須の文字列。コードの桁数などを漏らさないよう、空と不一致は同じ文言の 422 にする。
 */
class ActivateRequest extends FormRequest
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
        return ['invite_code' => ['required', 'string']];
    }

    /**
     * 設計書 3.4 のメッセージ（空・型の誤りも「コードが正しくありません。」にそろえる）。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'invite_code.required' => '招待コードは必須項目です。',
            'invite_code.string' => 'コードが正しくありません。',
        ];
    }
}
