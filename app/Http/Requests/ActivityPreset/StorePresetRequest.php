<?php

declare(strict_types=1);

namespace App\Http\Requests\ActivityPreset;

use App\Models\ActivityPreset;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * 【新規作成】P-01 選択肢の追加の入力検証。設計: docs/design/F-03 の 3、tables/activity_presets.md。
 * label は、前後の空白を除去し、英字を大文字にそろえた後の文字数が1〜100文字。
 * すでに同じ文言（大文字小文字の違いを含む）の選択肢があれば 422（label_hash で判定する）。
 */
class StorePresetRequest extends FormRequest
{
    /**
     * 認証は、ルートのミドルウェア（auth:sanctum）が行う。自分の選択肢だけを扱う。
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * 検証の前に、文言を正規化する。
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('label'))) {
            $this->merge(['label' => ActivityPreset::normalizeLabel($this->input('label'))]);
        }
    }

    /**
     * 検証ルール。
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return ['label' => ['required', 'string', 'max:100']];
    }

    /**
     * 重複の検査（同じ利用者の同じ label_hash がすでにあるか）。
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $exists = ActivityPreset::where('user_id', $this->user()->id)
                ->where('label_hash', ActivityPreset::hashLabel((string) $this->input('label')))
                ->exists();
            if ($exists) {
                $validator->errors()->add('label', 'この行動はすでに選択肢にあります。');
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
            'label.required' => '行動名は必須項目です。',
            'label.max' => '行動名は100文字以内で入力してください。',
        ];
    }
}
