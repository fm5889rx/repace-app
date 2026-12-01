<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Services\ClockMinutes;
use PHPUnit\Framework\TestCase;

/**
 * 【新規作成】時刻 "HH:MM" と分の整数の変換（ClockMinutes）の単体テスト。
 * 24:00（1440 分）の扱いと、形式が違う文字列を null にすることを確かめる。
 */
class ClockMinutesTest extends TestCase
{
    public function test_分を時刻の文字列にできる_1440は24時になる(): void
    {
        $this->assertSame('00:00', ClockMinutes::toHm(0));
        $this->assertSame('09:05', ClockMinutes::toHm(545));
        $this->assertSame('23:45', ClockMinutes::toHm(1425));
        $this->assertSame('24:00', ClockMinutes::toHm(ClockMinutes::DAY));
    }

    public function test_時刻の文字列を分にできる(): void
    {
        $this->assertSame(0, ClockMinutes::fromHm('00:00'));
        $this->assertSame(545, ClockMinutes::fromHm('09:05'));
        $this->assertSame(1440, ClockMinutes::fromHm('24:00'));
    }

    public function test_形式が違う文字列はnullになる(): void
    {
        foreach (['', '9:05', '09:5', '0905', '09:05:00', ' 09:05', '09:05 ', 'ab:cd', '０９：０５', "09:05\n"] as $bad) {
            $this->assertNull(ClockMinutes::fromHm($bad), "「{$bad}」は null になるはず");
        }
    }
}
