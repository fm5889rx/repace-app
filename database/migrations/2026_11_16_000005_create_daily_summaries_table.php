<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【新規作成】daily_summaries（日次サマリー。気分・疲労感・食事5項目・日記）の作成。
 * 設計: docs/design/tables/daily_summaries.md
 * 食事5項目と日記は NEXT で暗号化する列のため text（上限は FormRequest が守る）。
 * 気分・疲労感の3列は数値のまま（暗号化しない。共通方針 8.1）。
 */
return new class extends Migration
{
    /**
     * テーブルを作る。1日に1行（UNIQUE）。
     */
    public function up(): void
    {
        Schema::create('daily_summaries', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->date('record_date');
            $table->unsignedTinyInteger('morning_mood')->nullable();
            $table->unsignedTinyInteger('fatigue')->nullable();
            $table->unsignedTinyInteger('day_mood')->nullable();
            $table->text('breakfast')->nullable();
            $table->text('lunch')->nullable();
            $table->text('snack')->nullable();
            $table->text('dinner')->nullable();
            $table->text('alcohol')->nullable();
            $table->text('diary')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'record_date'], 'daily_summaries_user_id_record_date_unique');
        });
    }

    /**
     * テーブルを削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('daily_summaries');
    }
};
