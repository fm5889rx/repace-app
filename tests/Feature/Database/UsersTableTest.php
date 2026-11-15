<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * 【新規作成】users テーブルが設計（docs/design/tables/users.md）どおりに作られていることを確かめる。
 */
class UsersTableTest extends TestCase
{
    use RefreshDatabase;

    public function test_設計の列がそろっている(): void
    {
        $this->assertTrue(Schema::hasColumns('users', [
            'id', 'name', 'email', 'password', 'has_premium_access', 'doctor_memo',
        ]));
    }

    public function test_使わないテーブルは作られない(): void
    {
        foreach (['password_reset_tokens', 'sessions', 'jobs', 'job_batches', 'failed_jobs'] as $table) {
            $this->assertFalse(Schema::hasTable($table), "{$table} は作らない設計");
        }
    }

    public function test_登録直後はプレミアムアクセスなしで診察メモは空(): void
    {
        $user = User::factory()->create()->refresh();

        $this->assertFalse($user->has_premium_access);
        $this->assertNull($user->doctor_memo);
    }

    public function test_プレミアムアクセスは一括代入できない(): void
    {
        $user = User::create([
            'name' => '山田 太郎',
            'email' => 'taro@example.com',
            'password' => 'password-1234',
            'has_premium_access' => true,
        ])->refresh();

        $this->assertFalse($user->has_premium_access);
    }
}
