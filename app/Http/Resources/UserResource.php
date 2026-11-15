<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\User;
use App\Services\WeekCalendar;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * 【新規作成】ユーザー情報の JSON 整形（A-01・A-02・A-04 の data。設計: F-01・F-02 の 3）。
 * 週開始曜日は、今日に有効な履歴の行から求める。パスワードなどは含めない。
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'week_start_day' => app(WeekCalendar::class)->weekStartDayOn($this->resource),
            'has_premium_access' => $this->has_premium_access,
            'doctor_memo' => $this->doctor_memo,
        ];
    }
}
