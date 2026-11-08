<?php

/*
|--------------------------------------------------------------------------
| CORS（クロスオリジン）の設定
|--------------------------------------------------------------------------
|
| ブラウザ・iOS シミュレータ・Android エミュレータは、常に Next.js の URL だけと通信し、
| Next.js の rewrites が /api/* と /sanctum/* を Laravel へ中継する（同一オリジン。
| 設計書 1.5）。そのため、通常は CORS の許可は要らない（既定は許可オリジンなし）。
|
| 画面を介さず、別のオリジンから Laravel を直接呼ぶ検証（例: LAN 上の別端末のページから
| http://<ホストのIP>:8000 を呼ぶ）をするときだけ、.env で許可を足す。
|
| - CORS_ALLOWED_ORIGINS: 完全一致のオリジン（カンマ区切り）。
| - CORS_ALLOWED_ORIGINS_PATTERNS: 正規表現（カンマ区切り。例は .env.example）。
| - CORS_SUPPORTS_CREDENTIALS: Cookie を付ける場合だけ true（許可オリジンは * にしない）。
|
*/

$list = static fn (?string $value): array => array_values(array_filter(
    array_map('trim', explode(',', (string) $value)),
    static fn (string $item): bool => $item !== '',
));

return [

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $list(env('CORS_ALLOWED_ORIGINS')),

    'allowed_origins_patterns' => $list(env('CORS_ALLOWED_ORIGINS_PATTERNS')),

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => (bool) env('CORS_SUPPORTS_CREDENTIALS', false),

];
