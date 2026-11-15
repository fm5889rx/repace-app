<?php

declare(strict_types=1);

namespace App\UseCases\User;

use App\Exceptions\SettingsConflictException;
use App\Exceptions\WeekStartLockedException;
use App\Models\User;
use App\Models\WeekStartSetting;
use App\Services\WeekCalendar;
use App\Services\WeekStartService;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】S-01 週開始曜日の設定の業務操作。設計: docs/design/F-09_週開始曜日設定.md の 3・4、tables/week_start_settings.md の 2・4。
 * カレンダーで選んだ日 D の曜日が、D 以降の週の開始曜日になる。
 * 1つのトランザクションで、先に users の行を lockForUpdate して同じ利用者の保存を直列にする。
 * - D が P（まだ確定していない現在進行中の最新の週の初日）より前なら 422（code: week_start_locked）。
 * - 記録がない（L なし）: 2000-01-01 以外の行をすべて削除し、登録時の行の曜日を D の曜日に書き換える。
 * - 記録がある: L より後の行（予約済みの変更）をすべて削除し、D に有効な設定の曜日が D の曜日と同じなら行は追加しない
 *   （予定の取り消しだけ）。違えば effective_from=D の行を追加する。
 * 保存が重なって UNIQUE 違反になったときは 409。
 */
class UpdateSettingsAction
{
    private const BASE_DATE = '2000-01-01';

    public function __construct(private readonly WeekCalendar $calendar, private readonly WeekStartService $service) {}

    /**
     * 設定を保存し、選んだ日の曜日と有効開始日を返す。
     *
     * @return array{week_start_day: int, effective_from: string}
     *
     * @throws WeekStartLockedException P より前の日付（422）
     * @throws SettingsConflictException 保存が重なった（409）
     */
    public function execute(User $user, CarbonImmutable $date): array
    {
        try {
            return DB::transaction(function () use ($user, $date): array {
                User::whereKey($user->id)->lockForUpdate()->firstOrFail();

                $selectable = $this->service->selectableFrom($user);
                if ($date->lt($selectable)) {
                    throw new WeekStartLockedException($selectable->toDateString());
                }

                $day = $date->dayOfWeek;
                $latest = $this->service->latestRecordDate($user);

                if ($latest === null) {
                    WeekStartSetting::where('user_id', $user->id)->where('effective_from', '!=', self::BASE_DATE)->delete();
                    WeekStartSetting::where('user_id', $user->id)->where('effective_from', self::BASE_DATE)->update(['week_start_day' => $day]);
                } else {
                    // 予約済みの変更（L より後の行）を、すべて取り消す
                    WeekStartSetting::where('user_id', $user->id)->where('effective_from', '>', $latest->toDateString())->delete();

                    $applied = $this->calendar->settingsOf($user)->last(fn (array $s): bool => $s['from']->lte($date));
                    if ($applied === null || $applied['day'] !== $day) {
                        WeekStartSetting::create(['user_id' => $user->id, 'week_start_day' => $day, 'effective_from' => $date->toDateString()]);
                    }
                }

                return ['week_start_day' => $day, 'effective_from' => $date->toDateString()];
            });
        } catch (QueryException) {
            throw new SettingsConflictException;
        }
    }
}
