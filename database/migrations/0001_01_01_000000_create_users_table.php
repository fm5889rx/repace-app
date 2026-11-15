<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【変更】users テーブルの作成（Laravel 標準を設計に合わせて変更）。
 * 設計: docs/design/tables/users.md
 * - name は50文字（画面・API の上限と同じ）
 * - has_premium_access: PDF の印刷・保存の解放（既定 false）
 * - doctor_memo: 診察メモ（F-12。500文字以内は FormRequest が守る。NEXT で暗号化するため text）
 * - password_reset_tokens・sessions は使わないため作らない（共通方針 1）
 */
return new class extends Migration
{
    /**
     * users を作る。照合順序は utf8mb4_unicode_ci を明示する（TiDB の既定に依存しない）。
     */
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->string('name', 50);
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->boolean('has_premium_access')->default(false);
            $table->text('doctor_memo')->nullable();
            $table->rememberToken();
            $table->timestamps();
        });
    }

    /**
     * users を削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
