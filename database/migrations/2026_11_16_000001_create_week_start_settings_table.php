<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【新規作成】week_start_settings（週開始曜日の変更の履歴）の作成。
 * 設計: docs/design/tables/week_start_settings.md
 * 登録時の行は effective_from=2000-01-01（F-01 の Action が作る。ここでは作らない）。
 */
return new class extends Migration
{
    /**
     * テーブルを作る。履歴の取得と「日付 X に有効な行」の検索は UNIQUE の索引でまかなう。
     */
    public function up(): void
    {
        Schema::create('week_start_settings', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('week_start_day')->default(1);
            $table->date('effective_from');
            $table->timestamps();

            $table->unique(['user_id', 'effective_from'], 'week_start_settings_user_id_effective_from_unique');
        });
    }

    /**
     * テーブルを削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('week_start_settings');
    }
};
