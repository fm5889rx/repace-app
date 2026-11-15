<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Services\SleepCalculator;
use PHPUnit\Framework\TestCase;

/**
 * 【新規作成】睡眠時間の計算（docs/design/tables/activity_segments.md の 4）の単体テスト。
 * 連続した睡眠は、起きた日に全体を数える。週の境目（前日・翌日の区間）、丸1日の睡眠、重なりの扱いを確かめる。
 */
class SleepCalculatorTest extends TestCase
{
    private SleepCalculator $calc;

    protected function setUp(): void
    {
        parent::setUp();
        $this->calc = new SleepCalculator;
    }

    public function test_設計の値の例_夜の睡眠は起きた日に数える(): void
    {
        $sleep = [
            '2026-11-03' => [[0, 450], [1380, 1440]],
            '2026-11-04' => [[0, 360]],
        ];

        $m = $this->calc->minutesByDate($sleep, ['2026-11-03', '2026-11-04']);

        $this->assertSame(450, $m['2026-11-03']);
        $this->assertSame(420, $m['2026-11-04']);
        $this->assertSame(7.5, $this->calc->toHours($m['2026-11-03']));
        $this->assertSame(7.0, $this->calc->toHours($m['2026-11-04']));
    }

    public function test_丸1日が睡眠の日は24時間を超え_前日から続く分を足す(): void
    {
        $sleep = [
            '2026-11-02' => [[1320, 1440]],
            '2026-11-03' => [[0, 1440]],
            '2026-11-04' => [[0, 360]],
        ];

        $m = $this->calc->minutesByDate($sleep, ['2026-11-02', '2026-11-03', '2026-11-04']);

        $this->assertSame(0, $m['2026-11-02']);
        $this->assertSame(1560, $m['2026-11-03']);
        $this->assertSame(26.0, $this->calc->toHours($m['2026-11-03']));
        $this->assertSame(360, $m['2026-11-04']);
        $this->assertSame(1920, array_sum($m));
    }

    public function test_3日つながる入力でも合計は変わらない(): void
    {
        $sleep = [
            '2026-11-02' => [[1200, 1440]],
            '2026-11-03' => [[0, 1440]],
            '2026-11-04' => [[0, 1440]],
            '2026-11-05' => [[0, 300]],
        ];

        $m = $this->calc->minutesByDate($sleep, ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']);

        $this->assertSame(240 + 1440 + 1440 + 300, array_sum($m));
    }

    public function test_週の境目では前日と翌日の区間も使って計算する(): void
    {
        // 週の最初の日（11/16）の朝に、前の週の最終日（11/15）の夜から続く睡眠を含める
        $sleep = [
            '2026-11-15' => [[1380, 1440]],
            '2026-11-16' => [[0, 390]],
            '2026-11-22' => [[1320, 1440]],
            '2026-11-23' => [[0, 420]],
        ];

        $m = $this->calc->minutesByDate($sleep, ['2026-11-16', '2026-11-22']);

        $this->assertSame(450, $m['2026-11-16']);
        // 週の最終日の夜の睡眠は、翌週（起きた日）に数えるので、この日には含めない
        $this->assertSame(0, $m['2026-11-22']);
    }

    public function test_睡眠どうしが重なっても二重に数えない(): void
    {
        $sleep = ['2026-11-03' => [[0, 360], [300, 480], [420, 450]]];

        $this->assertSame(480, $this->calc->minutesByDate($sleep, ['2026-11-03'])['2026-11-03']);
    }

    public function test_睡眠がない日は0(): void
    {
        $this->assertSame(0, $this->calc->minutesByDate([], ['2026-11-03'])['2026-11-03']);
    }

    public function test_離れた2つの睡眠の合計を数える(): void
    {
        $sleep = ['2026-11-03' => [[0, 360], [840, 900]]];

        $this->assertSame(420, $this->calc->minutesByDate($sleep, ['2026-11-03'])['2026-11-03']);
    }

    public function test_末尾の睡眠があっても翌日に先頭の睡眠がなければ引かない(): void
    {
        $sleep = ['2026-11-03' => [[1380, 1440]], '2026-11-04' => [[60, 120]]];

        $this->assertSame(60, $this->calc->minutesByDate($sleep, ['2026-11-03'])['2026-11-03']);
    }

    public function test_時間は小数1位に四捨五入する(): void
    {
        $this->assertSame(1.7, $this->calc->toHours(100));
        $this->assertSame(0.0, $this->calc->toHours(0));
        $this->assertSame(7.3, $this->calc->toHours(440));
    }
}
