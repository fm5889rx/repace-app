<?php

declare(strict_types=1);

namespace App\Http\Requests\Activity;

use App\Rules\AllowedDate;
use App\Services\ClockMinutes;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * 【新規作成】R-02 行動記録の保存（その日の区間の置き換え。過去日のコピー F-13 も同じ API）の入力検証。
 * 設計: docs/design/F-03_24時間行動記録入力.md の 3、docs/design/tables/activity_segments.md の 2。
 * - 時刻は HH:MM（分は 00・15・30・45。start は 00:00〜23:45、end は 00:15〜24:00、end は start より後）。
 * - 同じ時間帯に重なってよい区間は最大2つ（15分の枠ごとに数える）。最大192件。
 * - content は、前後の空白を除去し、英字を大文字にそろえた後の文字数が1〜100文字。
 * - {date} は、YYYY-MM-DD の実在する日付で、2000-01-01 以上、今日を含む週の最終日以下。
 */
class SaveActivitiesRequest extends FormRequest
{
    private const TIME = '/^(([01]\d|2[0-3]):(00|15|30|45)|24:00)$/';

    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分のデータだけを書き込む。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * パスの日付を検証の対象にし、行動内容を正規化（前後の空白の除去・英字の大文字化）する。
     */
    protected function prepareForValidation(): void
    {
        $segments = $this->input('segments');
        if (is_array($segments)) {
            $segments = array_map(function (mixed $s): mixed {
                if (is_array($s) && isset($s['content']) && is_string($s['content'])) {
                    $s['content'] = mb_strtoupper(trim($s['content']));
                }

                return $s;
            }, $segments);
        }

        $this->merge(['date' => $this->route('date'), 'segments' => $segments]);
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'date' => [
                'bail',
                'required',
                'date_format:Y-m-d',
                new AllowedDate($this->user(), 'この日付はまだ入力できません。今週までの日付を指定してください。'),
            ],
            'segments' => ['present', 'array', 'max:192'],
            'segments.*' => ['array'],
            'segments.*.start' => ['required', 'string', 'regex:'.self::TIME, 'not_in:24:00'],
            'segments.*.end' => ['required', 'string', 'regex:'.self::TIME, 'not_in:00:00'],
            'segments.*.content' => ['required', 'string', 'max:100'],
            'segments.*.is_sleep' => ['sometimes', 'boolean'],
            'segments.*.is_highlight' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * 項目間の検査（end > start、重なりは最大2つ）。個々の項目にエラーがあるときは行わない。
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $slots = array_fill(0, 96, 0);
            foreach ($this->input('segments', []) as $i => $s) {
                $start = ClockMinutes::fromHm($s['start']);
                $end = ClockMinutes::fromHm($s['end']);
                if ($start === null || $end === null || $end <= $start) {
                    $validator->errors()->add("segments.{$i}.end", '終了時刻は開始時刻より後にしてください。');

                    return;
                }
                for ($slot = intdiv($start, ClockMinutes::STEP); $slot < intdiv($end, ClockMinutes::STEP); $slot++) {
                    if (++$slots[$slot] > 2) {
                        $validator->errors()->add('segments', '同じ時間帯に重ねられる行動は2つまでです。時間をずらすか、どちらかを削除してください。');

                        return;
                    }
                }
            }
        }];
    }

    /**
     * メッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'date.date_format' => '日付は YYYY-MM-DD の形式で指定してください。',
            'segments.present' => '行動の一覧は必須項目です。',
            'segments.array' => '行動の一覧は配列で指定してください。',
            'segments.max' => '1日の行動は192件までです。',
            'segments.*.array' => '行動の形式が正しくありません。',
            'segments.*.start.required' => '開始時刻は必須項目です。',
            'segments.*.start.regex' => '開始時刻は、15分きざみの HH:MM（00:00〜23:45）で指定してください。',
            'segments.*.start.not_in' => '開始時刻は、15分きざみの HH:MM（00:00〜23:45）で指定してください。',
            'segments.*.end.required' => '終了時刻は必須項目です。',
            'segments.*.end.regex' => '終了時刻は、15分きざみの HH:MM（00:15〜24:00）で指定してください。',
            'segments.*.end.not_in' => '終了時刻は、15分きざみの HH:MM（00:15〜24:00）で指定してください。',
            'segments.*.content.required' => '行動内容は必須項目です。',
            'segments.*.content.max' => '行動内容は100文字以内で入力してください。',
            'segments.*.is_sleep.boolean' => '睡眠の指定は true か false にしてください。',
            'segments.*.is_highlight.boolean' => '強調の指定は true か false にしてください。',
        ];
    }

    /**
     * 検証済みの区間を、保存用（分の整数）にして返す。開始・終了の昇順に並べる。
     *
     * @return list<array{start_minute: int, end_minute: int, content: string, is_sleep: bool, is_highlight: bool}>
     */
    public function segments(): array
    {
        $rows = array_map(fn (array $s): array => [
            'start_minute' => (int) ClockMinutes::fromHm($s['start']),
            'end_minute' => (int) ClockMinutes::fromHm($s['end']),
            'content' => $s['content'],
            'is_sleep' => (bool) ($s['is_sleep'] ?? false),
            'is_highlight' => (bool) ($s['is_highlight'] ?? false),
        ], $this->validated('segments'));

        usort($rows, fn (array $a, array $b): int => [$a['start_minute'], $a['end_minute']] <=> [$b['start_minute'], $b['end_minute']]);

        return $rows;
    }
}
