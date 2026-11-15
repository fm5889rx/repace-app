<?php

declare(strict_types=1);

namespace App\Exceptions;

use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】招待コードが一致しない（A-05。422）。コードの桁数などを漏らさないよう、空・不一致を同じ文言にする。
 */
class InvalidActivationCodeException extends ValidationException
{
    /**
     * 422（errors.invite_code）の例外を作る。
     */
    public static function make(): static
    {
        return static::withMessages(['invite_code' => ['コードが正しくありません。']]);
    }
}
