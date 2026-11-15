<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【新規作成】activity_presets（行動の選択肢・クイックタグ）の作成。
 * 設計: docs/design/tables/activity_presets.md
 * label は NEXT で暗号化する列のため text。暗号化すると UNIQUE にできないので、
 * 正規化後の文言の HMAC（label_hash）を最初から持ち、重複の判定に使う。
 */
return new class extends Migration
{
    /**
     * テーブルを作る。重複は (user_id, label_hash) の UNIQUE で防ぐ。
     */
    public function up(): void
    {
        Schema::create('activity_presets', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->text('label');
            $table->char('label_hash', 64);
            $table->boolean('is_sleep')->default(false);
            $table->unsignedInteger('use_count')->default(0);
            $table->dateTime('last_used_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'label_hash'], 'activity_presets_user_id_label_hash_unique');
        });
    }

    /**
     * テーブルを削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_presets');
    }
};
