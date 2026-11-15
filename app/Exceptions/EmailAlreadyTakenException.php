<?php

declare(strict_types=1);

namespace App\Exceptions;

use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】登録の同時実行で、メールの UNIQUE 制約に後から衝突したことを表す（F-01）。
 * 検証の段階で見つけた重複と同じ 422（メール重複）として返す（500 にしない。CLAUDE.md）。
 */
class EmailAlreadyTakenException extends ValidationException
{
    /**
     * 422（errors.email にメール重複の文言）の例外を作る。
     */
    public static function make(): static
    {
        return static::withMessages(['email' => ['このメールアドレスはすでに登録されています。']]);
    }
}
