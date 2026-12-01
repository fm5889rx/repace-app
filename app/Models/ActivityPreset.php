<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\ActivityPresetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 【新規作成】行動の選択肢（クイックタグ）。使った行動を自動で覚え、よく使う順に並べる。
 * 設計: docs/design/tables/activity_presets.md
 * label を保存するたびに、正規化後の文言の HMAC（label_hash）を同じ処理で更新する
 * （NEXT で label を暗号化しても、重複の判定は label_hash の UNIQUE で続けるため）。
 * is_sleep は「睡眠」だけ true（一括代入の対象。登録の Action が作る）。
 */
#[Fillable(['user_id', 'label', 'is_sleep', 'use_count', 'last_used_at'])]
class ActivityPreset extends Model
{
    /** @use HasFactory<ActivityPresetFactory> */
    use HasFactory, HasUlids;

    /** 登録時に作る初期の選択肢（この順に挿入する。末尾の「移動」「外出」は Ver.1.1.0 で追加。先頭の「睡眠」だけ is_sleep=true）。 */
    public const INITIAL_LABELS = ['睡眠', '食事', '入浴', '散歩', '家事', 'TV', 'リワーク', '移動', '外出'];

    /**
     * 保存の直前に label_hash を計算する。
     */
    protected static function booted(): void
    {
        static::saving(function (ActivityPreset $preset): void {
            if ($preset->isDirty('label') || $preset->label_hash === null) {
                $preset->label_hash = self::hashLabel((string) $preset->label);
            }
        });
    }

    /**
     * 文言の HMAC-SHA256（16進64文字）。キーは APP_KEY。文言は呼び出し側で正規化済みであること。
     */
    public static function hashLabel(string $label): string
    {
        return hash_hmac('sha256', $label, (string) config('app.key'));
    }

    /**
     * 英字を大文字にそろえ、前後の空白を除いた文言（行動内容・選択肢の保存の取り決め）。
     */
    public static function normalizeLabel(string $label): string
    {
        return mb_strtoupper(trim($label));
    }

    /**
     * 並び順（R-05）: 睡眠を先頭に固定し、利用回数の多い順、最近使った順、登録順。
     *
     * @param  Builder<ActivityPreset>  $query
     */
    public function scopeOrdered(Builder $query): void
    {
        $query->orderByDesc('is_sleep')
            ->orderByDesc('use_count')
            ->orderByDesc('last_used_at')
            ->orderBy('id');
    }

    /**
     * 属性のキャスト。
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_sleep' => 'boolean',
            'use_count' => 'integer',
            'last_used_at' => 'datetime',
        ];
    }

    /**
     * この選択肢の持ち主。
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
