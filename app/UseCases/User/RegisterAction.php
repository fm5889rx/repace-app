<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Exceptions\EmailAlreadyTakenException;
use App\Models\ActivityPreset;
use App\Models\User;
use App\Models\WeekStartSetting;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】ユーザー登録（A-01）の業務操作。設計: docs/design/F-01_ユーザー登録.md の 4・5。
 * 1つのトランザクションで、users・週開始曜日（月曜・2000-01-01 から）・初期の選択肢7件を作り、
 * 成功したらそのままログイン状態にする（セッション ID を再生成）。登録完了メールは送らない（NEXT）。
 */
class RegisterAction
{
    /**
     * 利用者と初期データを作ってログインさせる。
     * 同時登録で、メールの UNIQUE 制約に後から衝突したときは、422（メール重複）にする。
     *
     * @param  array{name: string, email: string, password: string}  $data
     *
     * @throws EmailAlreadyTakenException
     */
    public function execute(array $data): User
    {
        // FormRequest で正規化済みだが、Action を直接呼ぶ場合も、メールは小文字で保存する
        $data['email'] = mb_strtolower(trim($data['email']));

        try {
            $user = DB::transaction(function () use ($data): User {
                $user = User::create([
                    'name' => $data['name'],
                    'email' => $data['email'],
                    'password' => $data['password'],
                ]);

                WeekStartSetting::create([
                    'user_id' => $user->id,
                    'week_start_day' => 1,
                    'effective_from' => '2000-01-01',
                ]);

                // id の昇順が初期の並び順になる（睡眠が先頭）
                foreach (ActivityPreset::INITIAL_LABELS as $label) {
                    ActivityPreset::create([
                        'user_id' => $user->id,
                        'label' => $label,
                        'is_sleep' => $label === '睡眠',
                    ]);
                }

                return $user;
            });
        } catch (QueryException $e) {
            if ($this->isDuplicateEmail($e)) {
                throw EmailAlreadyTakenException::make();
            }

            throw $e;
        }

        Auth::guard('web')->login($user);
        if (request()->hasSession()) {
            request()->session()->regenerate();
        }

        return $user;
    }

    /**
     * メールの UNIQUE 制約違反か（MySQL・TiDB・SQLite のメッセージに users.email が含まれる）。
     */
    private function isDuplicateEmail(QueryException $e): bool
    {
        return str_contains($e->getMessage(), 'users_email_unique') || str_contains($e->getMessage(), 'users.email');
    }
}
