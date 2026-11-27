<?php

declare(strict_types=1);

namespace Tests\Feature\Rules;

use App\Models\User;
use App\Rules\AllowedDate;
use App\Rules\WeekStartDate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 【新規作成】日付のバリデーションルール（AllowedDate・WeekStartDate）の単体的な Feature テスト。
 * 形式が正しくない値は、このルールでは扱わず（date_format の役目）、エラーにしないことを確かめる。
 * 形式が正しく範囲外の値は、エラーにすることも確かめる。
 */
class DateRulesTest extends TestCase
{
    use RefreshDatabase;

    /**
     * ルールを実行して、失敗したときのメッセージの配列を返す。
     *
     * @return array<int, string>
     */
    private function run_rule(object $rule, mixed $value): array
    {
        $messages = [];
        $rule->validate('date', $value, function (string $message) use (&$messages): void {
            $messages[] = $message;
        });

        return $messages;
    }

    public function test_許可する日付の形式が正しくない値は判定せず通す(): void
    {
        $rule = new AllowedDate(User::factory()->create(), 'まだ入力できません。');

        foreach ([null, 20261116, '2026-13-45', '2026-02-30', '2026/11/16', '', 'abc'] as $bad) {
            $this->assertSame([], $this->run_rule($rule, $bad), var_export($bad, true).' は形式の検査に任せる');
        }
    }

    public function test_許可する日付が2000年より前や今週より先ならエラーになる(): void
    {
        $rule = new AllowedDate(User::factory()->create(), 'まだ入力できません。');

        $this->assertNotSame([], $this->run_rule($rule, '1999-12-31'));
        $this->assertSame(['まだ入力できません。'], $this->run_rule($rule, '2999-01-01'));
    }

    public function test_週の開始日の形式が正しくない値は判定せず通す(): void
    {
        $rule = new WeekStartDate(User::factory()->create());

        foreach ([null, 20261116, '2026-13-45', '2026-02-30', '2026/11/16', '', 'abc'] as $bad) {
            $this->assertSame([], $this->run_rule($rule, $bad), var_export($bad, true).' は形式の検査に任せる');
        }
    }
}
