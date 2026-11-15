<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 【新規作成】activity_segments（行動の区間。15分単位）の作成。
 * 設計: docs/design/tables/activity_segments.md
 * 時刻は「その日の0時からの分」の整数で持つ（24:00 は 1440）。
 * content は NEXT で暗号化する列のため text（100文字の上限は FormRequest が守る）。
 * UNIQUE は設けない（同じ時間帯に最大2つまで重なる区間を認めるため）。
 */
return new class extends Migration
{
    /**
     * テーブルを作る。週の取得・日の保存と削除・最新の記録日を、1つの複合索引でまかなう。
     * 索引名は、MySQL の識別子の上限（64文字）に収めるため、設計書の名前を短くしている。
     */
    public function up(): void
    {
        Schema::create('activity_segments', function (Blueprint $table): void {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';

            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->date('record_date');
            $table->unsignedSmallInteger('start_minute');
            $table->unsignedSmallInteger('end_minute');
            $table->text('content');
            $table->boolean('is_sleep')->default(false);
            $table->boolean('is_highlight')->default(false);
            $table->timestamps();

            $table->index(
                ['user_id', 'record_date', 'start_minute', 'end_minute'],
                'activity_segments_user_date_start_end_index',
            );
        });
    }

    /**
     * テーブルを削除する。
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_segments');
    }
};
