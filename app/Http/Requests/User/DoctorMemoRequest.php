<?php

declare(strict_types=1);

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

/**
 * 【新規作成】A-06 診察メモの保存の入力検証。設計: docs/design/F-12_診察メモ.md の 3。
 * doctor_memo は必須のキー（null または文字列）。前後の空白を除去し、500文字以内（コードポイント）。
 * 空は null として保存する。改行は \n にそろえて1文字と数える。
 */
class DoctorMemoRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分のメモだけを更新する。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 改行を \n にそろえる。
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('doctor_memo'))) {
            $this->merge(['doctor_memo' => str_replace(["\r\n", "\r"], "\n", $this->input('doctor_memo'))]);
        }
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return ['doctor_memo' => ['present', 'nullable', 'string', 'max:500']];
    }

    /**
     * メッセージ。
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'doctor_memo.present' => '診察メモを送ってください（空にするときは null）。',
            'doctor_memo.max' => '診察メモは500文字以内で入力してください。',
        ];
    }
}
