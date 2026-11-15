<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Exceptions\InvalidActivationCodeException;
use App\Models\User;

/**
 * 【新規作成】A-05 アクティベーション（招待コードによる PDF 出力の解放）の業務操作。
 * 設計: docs/design/PDF出力のアクティベーション.md の 5。
 * 設定 config('repace.activation_code')（環境変数 ACTIVATION_CODE）の固定値と、前後の空白を除き大文字小文字を
 * 区別せずに、hash_equals（タイミング攻撃への備え）で比べる。一致したら has_premium_access を true にする
 * （すでに true なら、何も変えない）。設定が空のときは、どんなコードも一致しない。
 * 試行回数の制限（1分に5回。利用者ごと）は、ルートのミドルウェア（throttle:activation）が行う。
 */
class ActivateAction
{
    /**
     * コードを照合し、一致したらプレミアムアクセスを有効にする。
     *
     * @throws InvalidActivationCodeException 一致しない（422）
     */
    public function execute(User $user, string $inviteCode): User
    {
        $expected = $this->normalize((string) config('repace.activation_code'));

        if ($expected === '' || ! hash_equals($expected, $this->normalize($inviteCode))) {
            throw InvalidActivationCodeException::make();
        }

        if (! $user->has_premium_access) {
            $user->forceFill(['has_premium_access' => true])->save();
        }

        return $user;
    }

    /**
     * 前後の空白を除き、小文字にそろえる。
     */
    private function normalize(string $code): string
    {
        return mb_strtolower(trim($code));
    }
}
