<?php

declare(strict_types=1);

namespace App\Http\Requests\Summary;

use App\Rules\AllowedDate;
use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】R-03 サマリーの保存（食事・日記・気分・疲労感。送った項目だけを更新する）の入力検証。
 * 設計: docs/design/F-04_3食食事記録・日記入力.md の 3、F-05、tables/daily_summaries.md。
 * - 気分・疲労感・1日の気分は 5〜100 の5刻み（null は消去）。
 * - 食事5項目は前後の空白を除去し、空なら null。合計70文字以内（保存済みの項目と合わせた結果は、Action が検証する）。
 * - 日記は90文字以内（改行は \n にそろえて1文字と数える）。文字数はコードポイントで数える。
 * - {date} は、2000-01-01 以上、今日を含む週の最終日以下。
 */
class SaveSummaryRequest extends FormRequest
{
    /** 保存できる項目（送られた項目だけを更新する）。 */
    public const FIELDS = ['morning_mood', 'fatigue', 'day_mood', 'breakfast', 'lunch', 'snack', 'dinner', 'alcohol', 'diary'];

    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分のデータだけを書き込む。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * パスの日付を検証の対象にし、日記の改行を \n にそろえる。
     */
    protected function prepareForValidation(): void
    {
        $merge = ['date' => $this->route('date')];
        if (is_string($this->input('diary'))) {
            $merge['diary'] = str_replace(["\r\n", "\r"], "\n", $this->input('diary'));
        }
        $this->merge($merge);
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $meal = ['sometimes', 'nullable', 'string', 'max:70'];
        $mood = ['sometimes', 'nullable', 'integer', 'between:5,100', 'multiple_of:5'];

        return [
            'date' => [
                'bail',
                'required',
                'date_format:Y-m-d',
                new AllowedDate($this->user(), 'この日付はまだ入力できません。今週までの日付を指定してください。'),
            ],
            'morning_mood' => $mood,
            'fatigue' => $mood,
            'day_mood' => $mood,
            'breakfast' => $meal,
            'lunch' => $meal,
            'snack' => $meal,
            'dinner' => $meal,
            'alcohol' => $meal,
            'diary' => ['sometimes', 'nullable', 'string', 'max:90'],
        ];
    }

    /**
     * メッセージ（設計書 3.4）。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        $mood = '気分と疲労感は、5から100までの5刻みで指定してください。';

        return [
            'date.date_format' => '日付は YYYY-MM-DD の形式で指定してください。',
            'morning_mood.integer' => $mood, 'morning_mood.between' => $mood, 'morning_mood.multiple_of' => $mood,
            'fatigue.integer' => $mood, 'fatigue.between' => $mood, 'fatigue.multiple_of' => $mood,
            'day_mood.integer' => $mood, 'day_mood.between' => $mood, 'day_mood.multiple_of' => $mood,
            'breakfast.max' => '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。',
            'lunch.max' => '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。',
            'snack.max' => '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。',
            'dinner.max' => '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。',
            'alcohol.max' => '食事（朝食・昼食・間食・夕食・飲酒）の合計は70文字以内で入力してください。',
            'diary.max' => '日記は90文字以内で入力してください。',
        ];
    }

    /**
     * 送られた項目だけを返す（null は消去を意味する。送られなかった項目は含めない）。
     *
     * @return array<string, int|string|null>
     */
    public function summaryInput(): array
    {
        $validated = $this->validated();

        return array_intersect_key($validated, array_flip(self::FIELDS));
    }
}
