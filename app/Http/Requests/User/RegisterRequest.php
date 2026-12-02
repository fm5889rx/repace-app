<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use App\Rules\PasswordPolicy;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * 【新規作成】ユーザー登録（A-01）の入力検証。設計: docs/design/F-01_ユーザー登録.md の 2・3。
 * ユーザー名は前後の空白を除去、メールは前後の空白を除去して小文字にそろえてから検証する
 * （大文字小文字だけが違うメールを重複として扱う）。招待コードなど、定義にない項目は受け取らない。
 */
class RegisterRequest extends FormRequest
{
    /**
     * 登録は未ログインの誰でも呼べる（ログイン済みは、ルートのミドルウェアが 403 にする）。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 検証の前に、ユーザー名とメールを正規化する。
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => is_string($this->input('name')) ? trim($this->input('name')) : $this->input('name'),
            'email' => is_string($this->input('email')) ? mb_strtolower(trim($this->input('email'))) : $this->input('email'),
        ]);
    }

    /**
     * 検証ルール。文字数はコードポイントで数える（Laravel の max は mb_strlen）。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:50'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:8', new PasswordPolicy($this->stringOrNull('email'), $this->stringOrNull('name'))],
            'password_confirmation' => ['required', 'string', 'same:password'],
        ];
    }

    /**
     * 設計書 3.4 とF-01 のメッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'ユーザー名は必須項目です。',
            'name.max' => 'ユーザー名は50文字以内で入力してください。',
            'email.required' => 'メールアドレスは必須項目です。',
            'email.email' => 'メールアドレスは正しい形式で入力してください。',
            'email.max' => 'メールアドレスは255文字以内で入力してください。',
            'email.unique' => 'このメールアドレスはすでに登録されています。',
            'password.required' => 'パスワードは必須項目です。',
            'password.min' => 'パスワードは8文字以上で入力してください。',
            'password_confirmation.required' => 'パスワード（確認用）は必須項目です。',
            'password_confirmation.same' => 'パスワード（確認用）がパスワードと一致しません。',
        ];
    }

    /**
     * 入力のうち、文字列のものだけを返す（それ以外は null）。パスワードの条件（PasswordPolicy）に渡す。
     */
    private function stringOrNull(string $key): ?string
    {
        $value = $this->input($key);

        return is_string($value) ? $value : null;
    }
}
