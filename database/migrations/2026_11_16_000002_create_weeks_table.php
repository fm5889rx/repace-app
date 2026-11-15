<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【新規作成】weeks（週ごとの目標・所感と、週の確定の状態）の作成。
 * 設計: docs/design/tables/weeks.md
 * weekly_goal・weekly_reflection は NEXT で暗号化する列のため text（上限は FormRequest が守る）。
 */
return new class extends Migration
{
    /**
     * テーブルを作る。1つの週に1行（UNIQUE）。
     */
    public function up(): void
    {
        Schema::create('weeks', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->date('start_date');
            $table->text('weekly_goal')->nullable();
            $table->text('weekly_reflection')->nullable();
            $table->boolean('is_confirmed')->default(false);
            $table->dateTime('confirmed_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'start_date'], 'weeks_user_id_start_date_unique');
        });
    }

    /**
     * テーブルを削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('weeks');
    }
};
