<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Exceptions\LoginLockedException;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】ログイン（A-02）の業務操作。設計: docs/design/F-02_ログイン・ログアウト.md の 3〜5。
 * 同じ メール+IP で5回失敗すると、24時間ロックする（正しいパスワードでも 429）。成功すると回数をリセットする。
 * 失敗回数とロックは、キャッシュ（CACHE_STORE=database）に保存し、再起動やスリープで消えないようにする。
 * パスワードの再設定（A-07）に成功すると、キーの世代が進み、すべての IP のロックと失敗回数が解除される。
 * メールは前後の空白を除去して小文字にそろえてから照合し、失敗回数も同じメールとして数える（大文字小文字を区別しない。
 * スマホの自動大文字化によるログイン失敗を防ぐ）。メールが存在しない場合も、パスワードの誤りと同じ文言・同じ回数の数え方にして、存在の有無を漏らさない。
 */
class LoginAction
{
    private const MAX_FAILURES = 5;

    public const LOCK_SECONDS = 86400;

    /**
     * ロック・失敗回数のキーの世代（メールごと）を持つキー。パスワードを再設定すると、世代が変わり、
     * 古い世代のロックと失敗回数は、すべての IP について使われなくなる（A-07）。
     */
    public static function generationKey(string $email): string
    {
        return "login:generation:{$email}";
    }

    /**
     * 認証してログインさせる。
     *
     * @throws LoginLockedException ロック中、または今回の失敗でロックされたとき（429）
     * @throws ValidationException 認証に失敗したとき（422。errors.email に共通文言）
     */
    public function execute(string $email, string $password, string $ip): User
    {
        // FormRequest で正規化済みだが、Action を直接呼ぶ場合も同じ扱いにする（失敗回数の数え方もそろえる）
        $email = mb_strtolower(trim($email));

        // 世代がないとき（再設定されたことがないとき）は、従来と同じキーにする
        $generation = Cache::get(self::generationKey($email));
        $suffix = $generation === null ? '' : "|g{$generation}";
        $failureKey = "login:failures:{$email}|{$ip}{$suffix}";
        $lockKey = "login:locked:{$email}|{$ip}{$suffix}";

        if (Cache::has($lockKey)) {
            throw new LoginLockedException;
        }

        if (! Auth::guard('web')->attempt(['email' => $email, 'password' => $password])) {
            RateLimiter::hit($failureKey, self::LOCK_SECONDS);

            if (RateLimiter::attempts($failureKey) >= self::MAX_FAILURES) {
                Cache::put($lockKey, true, self::LOCK_SECONDS);
                RateLimiter::clear($failureKey);

                throw new LoginLockedException;
            }

            throw ValidationException::withMessages([
                'email' => ['メールアドレスまたはパスワードが正しくありません。'],
            ]);
        }

        RateLimiter::clear($failureKey);
        if (request()->hasSession()) {
            request()->session()->regenerate();
        }

        /** @var User */
        return Auth::guard('web')->user();
    }
}
