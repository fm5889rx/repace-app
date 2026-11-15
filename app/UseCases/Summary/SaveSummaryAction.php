<?php

declare(strict_types=1);

namespace App\UseCases\Summary;

use App\Models\DailySummary;
use App\Models\User;
use App\Services\WeekLock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * 【新規作成】R-03 サマリーの保存の業務操作（食事・日記・気分・疲労感）。
 * 設計: docs/design/F-04_3食食事記録・日記入力.md の 3〜5、F-05、tables/daily_summaries.md の 2。
 * - 送られた項目だけを更新する（null は消去。送らなかった項目は変えない）。
 * - 食事5項目の合計は70文字以内（保存済みの項目と合わせた結果で検証する。コードポイントで数える）。
 * - 更新の結果、9つの値がすべて null になったら、その行を削除する（空の行を残さない）。
 * - トランザクションで、対象の週の行をロックして確定済みなら 409（週の行は、なければ作る）。
 */
class SaveSummaryAction
{
    private const MEALS = ['breakfast', 'lunch', 'snack', 'dinner', 'alcohol'];

    private const FIELDS = ['morning_mood', 'fatigue', 'day_mood', 'breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary'];

    public function __construct(private readonly WeekLock $lock) {}

    /**
     * サマリーを更新し、その日のサマリー全体（9項目）を返す。空の行を削除した場合は、すべて null。
     *
     * @param  array<string, int|string|null>  $input  送られた項目だけ
     * @return array<string, int|string|null>
     *
     * @throws ValidationException 食事の合計が70文字を超える（422）
     */
    public function execute(User $user, CarbonImmutable $date, array $input): array
    {
        $input = array_map(fn ($v) => is_string($v) ? ($v === '' || trim($v) === '' ? null : $v) : $v, $input);
        foreach (self::MEALS as $key) {
            if (array_key_exists($key, $input) && is_string($input[$key])) {
                $input[$key] = trim($input[$key]);
            }
        }

        return DB::transaction(function () use ($user, $date, $input): array {
            $this->lock->lockUnconfirmed($user, $date); // 確定済みなら 409

            $row = DailySummary::where('user_id', $user->id)->where('record_date', $date->toDateString())->first();
            $values = array_merge(
                array_fill_keys(self::FIELDS, null),
                $row === null ? [] : $row->only(self::FIELDS),
                $input,
            );

            $mealChars = array_sum(array_map(fn (string $k): int => mb_strlen((string) $values[$k]), self::MEALS));
            if ($mealChars > 70) {
                throw ValidationException::withMessages(['meals' => ['食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。']]);
            }

            if (array_filter($values, fn ($v) => $v !== null) === []) {
                $row?->delete();

                return array_fill_keys(self::FIELDS, null);
            }

            DailySummary::updateOrCreate(
                ['user_id' => $user->id, 'record_date' => $date->toDateString()],
                $values,
            );

            return $values;
        });
    }
}
