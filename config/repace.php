<?php

/*
|--------------------------------------------------------------------------
| RePace 独自の設定
|--------------------------------------------------------------------------
|
| 値は環境変数から読む（値は Git に入れない。.env.example には名前だけを書く）。
|
| - activation_code: W-05 の印刷・保存を解放する招待コード（固定の1つ。A-05）。
|   未設定（空）のときは、どんなコードも一致しない。
| - encouragement: 週の確定直後の労いメッセージ（F-14。R-09）。Gemini API の無料枠を使う。
|   api_key が空なら外部を呼ばず、定型文を返す。待ちは timeout 秒まで（超えたら定型文）。
|
*/

return [

    'activation_code' => env('ACTIVATION_CODE'),

    'encouragement' => [
        'api_key' => env('GEMINI_API_KEY'),
        'model' => env('ENCOURAGEMENT_MODEL') ?: 'gemini-3.5-flash-lite',
        'timeout' => (int) (env('ENCOURAGEMENT_TIMEOUT_SECONDS') ?: 3),
        'endpoint' => 'https://generativelanguage.googleapis.com/v1beta/models',
    ],

];
