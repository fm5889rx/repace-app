<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\Client\StrayRequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * 【新規作成】週の確定直後の「労いメッセージ」を作る（F-14。保存しない）。設計: docs/design/F-14_週確定時の労いメッセージ.md。
 * - 外部（Google Gemini API。無料枠の REST）へ送るのは、週の集計の数値だけ（記録した日数・平均睡眠時間・
 *   朝の気分と疲労感の平均）。日記・食事・所感・目標・行動の内容・診察メモ・名前・メール・ID・日付は送らない。
 * - APIキー未設定、待ちが timeout 秒（既定3秒）を超える、通信エラー、HTTP エラー（無料枠の上限を含む）、
 *   出力の検査に失敗（空・100文字超・改行・禁止語）のときは、外部を諦めて、集計の数値に応じた定型文を返す。
 *   このクラスは例外を投げない（呼び出し側の週の確定に影響させない）。
 * - 集計の数値・生成した文は、ログに出さない。
 */
class EncouragementService
{
    /** 生成文の最大の文字数（コードポイント）。 */
    public const MAX_LENGTH = 100;

    /** 助言・診断に当たる語（出力に含まれていたら捨てて定型文にする。簡易な一覧）。 */
    private const FORBIDDEN = ['診断', '治療', '受診', '服薬', '薬を', '病院', 'べき', 'なさい', 'ください', 'しましょう', '頑張って', 'がんばって'];

    /**
     * 労いメッセージを返す。
     *
     * @param  array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}  $stats
     * @return array{message: string, source: 'ai'|'fallback'}
     */
    public function generate(array $stats): array
    {
        $key = (string) config('repace.encouragement.api_key');
        if ($key === '' || $stats['recorded_days'] === 0) {
            return $this->fallback($stats);
        }

        try {
            $message = $this->ask($key, $stats);
        } catch (StrayRequestException $e) {
            throw $e; // テストで、モックしていない通信を見逃さない
        } catch (ConnectionException|RequestException $e) {
            // 原因の切り分け用に、例外の説明文を残す（cURL の状態など。キー・数値・生成文は含まない）
            Log::warning('労いメッセージの生成に失敗しました（通信）。定型文に切り替えます。', [
                'exception' => $e::class,
                'detail' => mb_substr($e->getMessage(), 0, 200),
                'timeout' => (int) config('repace.encouragement.timeout'),
            ]);

            return $this->fallback($stats);
        } catch (\Throwable $e) {
            Log::warning('労いメッセージの生成に失敗しました。定型文に切り替えます。', [
                'exception' => $e::class,
                'detail' => mb_substr($e->getMessage(), 0, 200),
            ]);

            return $this->fallback($stats);
        }

        return $message === null ? $this->fallback($stats) : ['message' => $message, 'source' => 'ai'];
    }

    /**
     * Gemini API を1回だけ呼び、検査に通った文を返す（通らなければ null）。
     *
     * @param  array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}  $stats
     */
    private function ask(string $key, array $stats): ?string
    {
        $cfg = config('repace.encouragement');
        $response = $this->post($key, $cfg, $stats, true);
        if ($response->status() === 400 && $this->thinkingConfig((string) $cfg['model']) !== null) {
            // 思考の設定を受け付けないモデルがあるので、外してもう一度だけ送る
            $response = $this->post($key, $cfg, $stats, false);
        } elseif ($response->status() === 503) {
            // モデルの一時的な混雑（高い需要）。数秒で空くことが多いので、同じ内容でもう一度だけ送る
            $response = $this->post($key, $cfg, $stats, true);
        }

        if (! $response->successful()) {
            // 原因の切り分け用に、HTTP の状態と Google のエラー区分だけを残す（数値・生成文は残さない）
            Log::warning('労いメッセージの生成が拒否されました。定型文に切り替えます。', [
                'http_status' => $response->status(),
                'google_status' => $response->json('error.status'),
                'google_message' => mb_substr((string) $response->json('error.message'), 0, 200),
                'model' => $cfg['model'],
            ]);

            return null;
        }

        $text = $response->json('candidates.0.content.parts.0.text');
        if (! is_string($text)) {
            Log::warning('労いメッセージの生成結果に本文がありませんでした。定型文に切り替えます。', [
                'reason' => 'no_text',
                'finish_reason' => $response->json('candidates.0.finishReason'),
                'block_reason' => $response->json('promptFeedback.blockReason'),
                'model' => $cfg['model'],
            ]);

            return null;
        }

        $message = $this->validated($text);
        if ($message === null) {
            // 捨てた理由の区分だけを残す（生成した文そのものは残さない）
            Log::warning('労いメッセージの生成文が検査に通りませんでした。定型文に切り替えます。', [
                'reason' => $this->rejectReason($text),
                'model' => $cfg['model'],
            ]);
        }

        return $message;
    }

    /**
     * 考える量を最小にする設定（速さのため）。書き方はモデルの世代で違う: 2.5 系は thinkingBudget=0、
     * 3 系は thinkingLevel=minimal（3 系に thinkingBudget=0 を送ると 400 で拒否される。実機で確認）。
     * 上記以外のモデルには付けない。
     *
     * @return array<string, int|string>|null
     */
    private function thinkingConfig(string $model): ?array
    {
        return match (true) {
            str_starts_with($model, 'gemini-2.5') => ['thinkingBudget' => 0],
            str_starts_with($model, 'gemini-3') => ['thinkingLevel' => 'minimal'],
            default => null,
        };
    }

    /**
     * Gemini API へ1回送る。$withThinking が true なら、モデルに合わせた「考える量を最小にする」設定を付ける。
     *
     * @param  array<string, mixed>  $cfg
     * @param  array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}  $stats
     */
    private function post(string $key, array $cfg, array $stats, bool $withThinking): Response
    {
        $generation = ['maxOutputTokens' => 200, 'temperature' => 0.7];
        $thinking = $withThinking ? $this->thinkingConfig((string) $cfg['model']) : null;
        if ($thinking !== null) {
            $generation['thinkingConfig'] = $thinking;
        }

        return Http::withHeaders(['x-goog-api-key' => $key])
            ->timeout((int) $cfg['timeout'])
            ->acceptJson()
            ->asJson()
            ->post("{$cfg['endpoint']}/{$cfg['model']}:generateContent", [
                'contents' => [['parts' => [['text' => $this->prompt($stats)]]]],
                'generationConfig' => $generation,
            ]);
    }

    /**
     * 外部へ送る指示（集計の数値だけを含める。入力のない項目は含めない）。
     *
     * @param  array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}  $stats
     */
    private function prompt(array $stats): string
    {
        $lines = ["記録した日数: {$stats['recorded_days']}日（1週間のうち）"];
        if ($stats['avg_sleep_hours'] !== null) {
            $lines[] = "平均の睡眠時間: {$stats['avg_sleep_hours']}時間";
        }
        if ($stats['avg_morning_mood'] !== null) {
            $lines[] = "朝の気分の平均: {$stats['avg_morning_mood']}（5〜100）";
        }
        if ($stats['avg_fatigue'] !== null) {
            $lines[] = "疲労感の強さの平均: {$stats['avg_fatigue']}（5〜100）";
        }

        return 'あなたは、おだやかな聞き役です。次の数値だけを根拠に、日本語の敬体で、'.self::MAX_LENGTH.'文字以内の労いの文を1つだけ書いてください。'
            ."数値を「良い・悪い」と評価しない、助言・診断・他との比較・命令・質問をしない、数値にない事実を足さない、改行しない、という条件を守ってください。「〜してください」「頑張って」「〜しましょう」のような、依頼・励ましの言い方も使わないでください。数値を並べるだけの文にせず、「おつかれさまでした」と受け止める文にしてください。\n"
            .implode("\n", $lines);
    }

    /**
     * 検査に通らない理由の区分を返す（empty / too_long / newline / forbidden_word。通るなら ok）。
     */
    private function rejectReason(string $text): string
    {
        $text = trim($text);

        return match (true) {
            $text === '' => 'empty',
            mb_strlen($text) > self::MAX_LENGTH => 'too_long',
            preg_match('/[\r\n]/', $text) === 1 => 'newline',
            collect(self::FORBIDDEN)->contains(fn (string $w): bool => str_contains($text, $w)) => 'forbidden_word',
            default => 'ok',
        };
    }

    /**
     * 出力の検査: 空でない・100文字以内・改行なし・禁止語なし。通ればその文、通らなければ null。
     */
    private function validated(string $text): ?string
    {
        $text = trim($text);
        if ($text === '' || mb_strlen($text) > self::MAX_LENGTH || preg_match('/[\r\n]/', $text) === 1) {
            return null;
        }
        foreach (self::FORBIDDEN as $word) {
            if (str_contains($text, $word)) {
                return null;
            }
        }

        return $text;
    }

    /**
     * 集計の数値に応じた、やさしい定型文（100文字以内。評価をしない）。
     *
     * @param  array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}  $stats
     * @return array{message: string, source: 'fallback'}
     */
    public function fallback(array $stats): array
    {
        if ($stats['recorded_days'] === 0) {
            return ['message' => '今週は記録のない週でしたが、ここまで進められました。そのときの調子に合わせて、また気が向いたときに書きましょう。おつかれさまでした。', 'source' => 'fallback'];
        }

        $first = "今週は{$stats['recorded_days']}日分の記録が残りました。";
        $last = '今週もおつかれさまでした。ゆっくり休んでくださいね。';
        $sleep = $stats['avg_sleep_hours'] === null ? '' : '平均の睡眠は約'.number_format($stats['avg_sleep_hours'], 1).'時間でした。';

        $full = $first.$sleep.$last;

        return ['message' => mb_strlen($full) <= self::MAX_LENGTH ? $full : $first.$last, 'source' => 'fallback'];
    }
}
