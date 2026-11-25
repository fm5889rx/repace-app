<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】パスワード再設定（A-07）の業務操作。設計: docs/design/F-02_ログイン・ログアウト.md の「パスワードの再設定」。
 * メールを送らない版（12/1 版）。メールアドレスとユーザー名の「両方が一致する」利用者だけ、パスワードを更新する。
 * 一致しない・メールが存在しないときは、どちらも同じ文言・同じ状態コード（422）で返し、存在の有無を漏らさない。
 * 更新したら、ログイン失敗の回数とロックを、すべての IP について解除する（LoginAction のキーの世代を進める）。
 * 回数制限（メールごと・IP ごとに 1 分 5 回）は、ルートの throttle:password-reset で行う。
 * 注意: 本人確認の弱さ（ユーザー名は秘密ではない）を許容した暫定の設計。商用公開時は、メールのリンク方式に置き換える。
 */
class ResetPasswordAction
{
    /** 一致しないときの共通文言（メールが存在しない場合と区別しない）。 */
    public const MISMATCH_MESSAGE = '入力内容が一致しません。';

    /** ユーザー名欄の共通文言。ユーザー名は登録時と完全に同じ表記でなければならないことを伝える（メールが存在しない場合も同じ）。 */
    public const NAME_MISMATCH_MESSAGE = 'ユーザー名が登録内容と一致しません。大文字・小文字、全角・半角、空白も登録時と同じ表記で入力してください。';

    /**
     * 本人確認のうえ、パスワードを更新する。
     *
     * @throws ValidationException 一致しない・存在しないとき（422。errors.email に共通文言）
     */
    public function execute(string $email, string $name, string $password): User
    {
        // FormRequest で正規化済みだが、Action を直接呼ぶ場合も同じ扱いにする
        $email = mb_strtolower(trim($email));
        $name = trim($name);

        $user = User::query()->where('email', $email)->first();

        if ($user === null || ! hash_equals($user->name, $name)) {
            // 存在しないメールのときも、ハッシュ化の時間を使い、応答時間の差で存在を推測されにくくする
            Hash::make($password);

            throw ValidationException::withMessages([
                'email' => [self::MISMATCH_MESSAGE],
                'name' => [self::NAME_MISMATCH_MESSAGE],
            ]);
        }

        $user->password = $password; // hashed キャストで bcrypt になる
        $user->save();

        // ログイン失敗の回数とロックは、メール + IP のキー。IP ごとに別なので、一覧して消す代わりに、世代を進めて無効にする
        Cache::put(LoginAction::generationKey($email), (string) hrtime(true), LoginAction::LOCK_SECONDS * 2);

        return $user;
    }
}
