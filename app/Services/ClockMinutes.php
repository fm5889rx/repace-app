<?php

declare(strict_types=1);

namespace App\Services;

/**
 * 【新規作成】時刻の表記 "HH:MM" と、「その日の0時からの分」の整数の変換。
 * 区間の時刻は DB では分の整数（24:00 は 1440）で持ち、API では "HH:MM"（終了は "24:00" まで）で入出力する。
 * 設計: docs/design/tables/activity_segments.md の 1。
 */
final class ClockMinutes
{
    /** 1日の分数（24:00）。 */
    public const DAY = 1440;

    /** 区間の最小の単位（分）。 */
    public const STEP = 15;

    /**
     * 分の整数を "HH:MM" にする（1440 は "24:00"）。
     */
    public static function toHm(int $minutes): string
    {
        return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
    }

    /**
     * "HH:MM" を分の整数にする。形式が違うときは null。
     */
    public static function fromHm(string $hm): ?int
    {
        if (preg_match('/^(\d{2}):(\d{2})$/D', $hm, $m) !== 1) {
            return null;
        }

        return ((int) $m[1]) * 60 + (int) $m[2];
    }
}
