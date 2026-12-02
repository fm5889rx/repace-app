<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use App\Rules\PasswordPolicy;
use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】パスワード再設定（A-07）の入力検証。設計: docs/design/F-02_ログイン・ログアウト.md の「パスワードの再設定」。
 * メールは前後の空白を除去して小文字にそろえ、ユーザー名は前後の空白を除去してから検証する。
 * 新しいパスワードの条件は登録（RegisterRequest）と同じ（8 文字以上）。条件を強めるときは、登録・再設定・画面側の 3 か所をそろえる。
 */
class ResetPasswordRequest extends FormRequest
{
    /**
     * 再設定は未ログインの誰でも呼べる（ログイン済みは、ルートのミドルウェアが 403 にする）。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 検証の前に、メールとユーザー名を正規化する。
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => is_string($this->input('email')) ? mb_strtolower(trim($this->input('email'))) : $this->input('email'),
            'name' => is_string($this->input('name')) ? trim($this->input('name')) : $this->input('name'),
        ]);
    }

    /**
     * 検証ルール。メールとユーザー名の一致の判定は、Action で行う（形式の検査だけをここで行う）。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'max:255'],
            'name' => ['required', 'string', 'max:50'],
            'password' => ['required', 'string', 'min:8', new PasswordPolicy($this->stringOrNull('email'), $this->stringOrNull('name'))],
            'password_confirmation' => ['required', 'string', 'same:password'],
        ];
    }

    /**
     * 設計書 3.4 と F-02 のメッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.required' => 'メールアドレスは必須項目です。',
            'name.required' => 'ユーザー名は必須項目です。',
            'password.required' => '新しいパスワードは必須項目です。',
            'password.min' => '新しいパスワードは8文字以上で入力してください。',
            'password_confirmation.required' => '新しいパスワード（確認用）は必須項目です。',
            'password_confirmation.same' => '新しいパスワード（確認用）が新しいパスワードと一致しません。',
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
