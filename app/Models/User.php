<?php

declare(strict_types=1);

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

/**
 * 【変更】利用者。登録・ログイン・PDF 出力の解放（has_premium_access）・診察メモ（doctor_memo）を持つ。
 * has_premium_access は一括代入できない（アクティベーションの Action だけが更新する）。
 * Sanctum は SPA の Cookie 認証で使う（API トークンは発行しない。HasApiTokens は、テストの Sanctum::actingAs のために付ける）。
 * doctor_memo は NEXT で 'encrypted' キャストにする（docs/design/tables/00_共通方針.md 8）。
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasUlids, Notifiable;

    /**
     * 作成直後（DB から読み直す前）の既定値。DB の既定値と同じにする（登録の応答に false を含めるため）。
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'has_premium_access' => false,
        'doctor_memo' => null,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'has_premium_access' => 'boolean',
        ];
    }

    /**
     * 週開始曜日の変更の履歴。
     *
     * @return HasMany<WeekStartSetting, $this>
     */
    public function weekStartSettings(): HasMany
    {
        return $this->hasMany(WeekStartSetting::class);
    }

    /**
     * 週ごとの目標・所感・確定の状態。
     *
     * @return HasMany<Week, $this>
     */
    public function weeks(): HasMany
    {
        return $this->hasMany(Week::class);
    }

    /**
     * 日次サマリー。
     *
     * @return HasMany<DailySummary, $this>
     */
    public function dailySummaries(): HasMany
    {
        return $this->hasMany(DailySummary::class);
    }

    /**
     * 行動の区間。
     *
     * @return HasMany<ActivitySegment, $this>
     */
    public function activitySegments(): HasMany
    {
        return $this->hasMany(ActivitySegment::class);
    }

    /**
     * 行動の選択肢。
     *
     * @return HasMany<ActivityPreset, $this>
     */
    public function activityPresets(): HasMany
    {
        return $this->hasMany(ActivityPreset::class);
    }
}
