<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】ログイン（A-02）の入力検証。設計: docs/design/F-02_ログイン・ログアウト.md。
 * メールは前後の空白を除去して小文字にそろえる。形式や長さの細かい検査はしない
 * （誤りは、認証失敗の共通文言で返し、メールの存在有無を区別しない）。
 */
class LoginRequest extends FormRequest
{
    /**
     * ログインは未ログインの誰でも呼べる（ログイン済みは、ルートのミドルウェアが 403 にする）。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 検証の前に、メールを正規化する。
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string'],
            'password' => ['required', 'string'],
        ];
    }

    /**
     * 設計書 3.4 のメッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.required' => 'メールアドレスは必須項目です。',
            'password.required' => 'パスワードは必須項目です。',
        ];
    }
}
