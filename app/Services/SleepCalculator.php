<?php

declare(strict_types=1);

namespace App\Services;

/**
 * 【新規作成】日ごとの睡眠時間の計算（保存しない。取得のたびに is_sleep の区間から計算する）。
 * 設計: docs/design/tables/activity_segments.md の 4。**連続した睡眠は、起きた日に全体を数える**。
 *
 * 日 X の睡眠（分）= |S(X)|
 *   − （翌日 X+1 に先頭の塊（0 分から始まる）があり、X が丸1日の睡眠でないときの tail(X)）
 *   ＋ （X に先頭の塊があり、X−1 が丸1日の睡眠でないときの tail(X−1)）
 * S(X) は日 X の睡眠区間の和集合（重なりは1回だけ数える）、tail(X) は 1440 分で終わる塊の長さ。
 * 丸1日（0〜1440 全体）が睡眠の日は、そこで睡眠を区切る（前日から続く分と24時間を数える）。
 * 週の境目でも同じ規則のため、呼び出し側は、週の前日と翌日の区間も渡す。
 */
class SleepCalculator
{
    /**
     * 日付ごとの睡眠区間から、指定した日の睡眠時間（分）を求める。
     *
     * @param  array<string, list<array{int, int}>>  $sleepByDate  日付（Y-m-d）→ 睡眠区間 [開始分, 終了分] の一覧（前日・翌日を含める）
     * @param  list<string>  $dates  求める日付（Y-m-d）
     * @return array<string, int> 日付 → 睡眠時間（分）
     */
    public function minutesByDate(array $sleepByDate, array $dates): array
    {
        $blocks = [];
        $block = function (string $date) use (&$blocks, $sleepByDate): array {
            return $blocks[$date] ??= $this->summarize($sleepByDate[$date] ?? []);
        };

        $result = [];
        foreach ($dates as $date) {
            $today = $block($date);
            $prev = $block(date('Y-m-d', strtotime($date.' -1 day')));
            $next = $block(date('Y-m-d', strtotime($date.' +1 day')));

            $minutes = $today['total'];
            if ($next['head'] && ! $today['full']) {
                $minutes -= $today['tail'];
            }
            if ($today['head'] && ! $prev['full']) {
                $minutes += $prev['tail'];
            }
            $result[$date] = $minutes;
        }

        return $result;
    }

    /**
     * 分を時間にする（60で割り、小数1位に四捨五入）。
     */
    public function toHours(int $minutes): float
    {
        return round($minutes / 60, 1);
    }

    /**
     * 1日分の睡眠区間の和集合から、合計・先頭の塊の有無・末尾の塊の長さ・丸1日かを求める。
     *
     * @param  list<array{int, int}>  $intervals
     * @return array{total: int, head: bool, tail: int, full: bool}
     */
    private function summarize(array $intervals): array
    {
        usort($intervals, fn (array $a, array $b): int => $a <=> $b);

        $merged = [];
        foreach ($intervals as [$start, $end]) {
            $last = count($merged) - 1;
            if ($last >= 0 && $start <= $merged[$last][1]) {
                $merged[$last][1] = max($merged[$last][1], $end);
            } else {
                $merged[] = [$start, $end];
            }
        }

        $total = array_sum(array_map(fn (array $m): int => $m[1] - $m[0], $merged));
        $head = $merged !== [] && $merged[0][0] === 0;
        $lastBlock = $merged === [] ? null : $merged[count($merged) - 1];
        $tail = $lastBlock !== null && $lastBlock[1] === ClockMinutes::DAY ? $lastBlock[1] - $lastBlock[0] : 0;
        $full = count($merged) === 1 && $merged[0][0] === 0 && $merged[0][1] === ClockMinutes::DAY;

        return ['total' => $total, 'head' => $head, 'tail' => $tail, 'full' => $full];
    }
}
