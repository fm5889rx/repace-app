<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * 【新規作成】パスワードの条件（登録 A-01・再設定 A-07 で共通。設計: docs/design/F-01_ユーザー登録.md の 2.1）。
 * 長さ（8文字以上）は、呼び出し側の `min:8` で検査する。ここでは、次の3つを検査する（最初に当たった1つだけを返す）。
 * (1) 英字と数字を、どちらも含める。 (2) よく使われるパスワードではない。
 * (3) メールアドレス（全体、または @ より前）・ユーザー名と同じではない（大文字小文字は区別しない）。
 * 画面側の同じ検査は frontend/src/lib/passwordPolicy.ts。条件を変えるときは、3 か所（ここ・画面側・設計書）をそろえる。
 * ログイン時には、この条件をかけない（条件を強める前に登録した人が、今のパスワードでログインできるように）。
 */
final class PasswordPolicy implements ValidationRule
{
    public const MESSAGE_COMPOSITION = 'パスワードは、英字と数字の両方を含めて入力してください。';

    public const MESSAGE_COMMON = 'よく使われるパスワードのため、使えません。別のパスワードにしてください。';

    public const MESSAGE_PERSONAL = 'メールアドレスやユーザー名と同じパスワードは使えません。別のパスワードにしてください。';

    /**
     * よく使われるパスワード（英字と数字を含む、8文字以上のものだけ。小文字にそろえて比べる）。
     * 画面側（passwordPolicy.ts の COMMON_PASSWORDS）と同じ並びにする。
     *
     * @var list<string>
     */
    public const COMMON_PASSWORDS = [
        'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'p@ssw0rd', 'p@ssword1',
        'qwerty123', 'qwerty1234', 'qwerty12345', 'abc12345', 'abc123456', 'abcd1234', 'a1b2c3d4',
        '1qaz2wsx', '1q2w3e4r', 'q1w2e3r4', 'zaq12wsx', 'admin123', 'admin1234', 'welcome1', 'welcome123',
        'letmein123', 'iloveyou1', 'monkey123', 'dragon123', 'master123', 'login123', 'test1234', 'test12345',
        'pass1234', 'changeme1', 'sunshine1', 'princess1', 'football1', 'baseball1',
    ];

    /**
     * @param  string|null  $email  メールアドレス（正規化後）。画面にない呼び出しでは null
     * @param  string|null  $name  ユーザー名（正規化後）
     */
    public function __construct(
        private readonly ?string $email = null,
        private readonly ?string $name = null,
    ) {}

    /**
     * 検査する。条件を満たさないときは、$fail に日本語の文言を渡す。
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            return;
        }

        if (preg_match('/[A-Za-z]/', $value) !== 1 || preg_match('/[0-9]/', $value) !== 1) {
            $fail(self::MESSAGE_COMPOSITION);

            return;
        }

        $lower = mb_strtolower(trim($value));

        if (in_array($lower, self::COMMON_PASSWORDS, true)) {
            $fail(self::MESSAGE_COMMON);

            return;
        }

        if (in_array($lower, $this->personalValues(), true)) {
            $fail(self::MESSAGE_PERSONAL);
        }
    }

    /**
     * 同じにしてはいけない値（小文字）。メールは全体と @ より前、ユーザー名はそのまま。
     *
     * @return list<string>
     */
    private function personalValues(): array
    {
        $values = [];

        if ($this->email !== null && trim($this->email) !== '') {
            $email = mb_strtolower(trim($this->email));
            $values[] = $email;
            $values[] = explode('@', $email)[0];
        }

        if ($this->name !== null && trim($this->name) !== '') {
            $values[] = mb_strtolower(trim($this->name));
        }

        return array_values(array_filter($values, fn (string $v): bool => $v !== ''));
    }
}
