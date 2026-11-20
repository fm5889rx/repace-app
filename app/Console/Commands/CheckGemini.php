<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\EncouragementService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * 【新規作成】app/Console/Commands/CheckGemini.php
 * 労いメッセージ（F-14）が使う Gemini API を、接続中の環境の設定（API キー・モデル・待ち時間）で、実際に呼んで確かめる
 * 開発用コマンド。定型文に切り替わる原因（キー・モデル名・待ち・リクエストの形）を切り分けるために使う。
 * 送るのは固定のサンプルの数値だけ（利用者のデータは使わない）。API キーの値は表示しない。
 * 使い方: php artisan encouragement:check [--model=モデル名] [--timeout=秒]
 */
class CheckGemini extends Command
{
    protected $signature = 'encouragement:check {--model= : 試すモデル名（省略時は設定の値）} {--timeout= : 待ち時間の秒数（省略時は設定の値）}';

    protected $description = 'Gemini API を実際に呼んで、労いメッセージが AI で作れるかを確かめる';

    /** 試しに送る、固定のサンプルの数値。 */
    private const SAMPLE = ['recorded_days' => 5, 'avg_sleep_hours' => 6.5, 'avg_morning_mood' => 60, 'avg_fatigue' => 40];

    /**
     * 実行の入口。設定の表示 → 思考の設定の違い4通りで1回ずつ → アプリの本番と同じ経路（検査・定型文への切り替えを含む）で1回。
     */
    public function handle(EncouragementService $service): int
    {
        $key = (string) config('repace.encouragement.api_key');
        $model = (string) ($this->option('model') ?: config('repace.encouragement.model'));
        $timeout = (int) ($this->option('timeout') ?: config('repace.encouragement.timeout'));

        $this->line('API キー: '.($key === '' ? '未設定（このままだと必ず定型文になります）' : '設定あり（'.mb_strlen($key).' 文字。値は表示しません）'));
        $this->line("モデル: {$model} / 待ち: {$timeout} 秒");
        if ($key === '') {
            return self::FAILURE;
        }

        // 思考（考える処理）の設定の違いで、拒否されないか・速さがどう変わるかを比べる
        $variants = [
            '思考の設定なし' => null,
            'thinkingBudget=0（2.5 系の書き方）' => ['thinkingBudget' => 0],
            'thinkingLevel=minimal（3.x 系の書き方）' => ['thinkingLevel' => 'minimal'],
            'thinkingLevel=low（3.x 系の書き方）' => ['thinkingLevel' => 'low'],
        ];
        foreach ($variants as $label => $thinking) {
            $this->newLine();
            $this->info("【{$label}】");
            $this->call1($key, $model, $timeout, $thinking);
        }

        $this->newLine();
        $this->info('【アプリと同じ経路（generate）】');
        config(['repace.encouragement.model' => $model, 'repace.encouragement.timeout' => $timeout]);
        $start = microtime(true);
        $result = $service->generate(self::SAMPLE);
        $this->line(sprintf('所要時間: %.1f 秒', microtime(true) - $start));
        $this->line('source: '.$result['source'].'（ai なら成功、fallback なら定型文）');
        $this->line('message: '.$result['message']);

        return $result['source'] === 'ai' ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Gemini API を1回呼び、状態・所要時間・エラーの内容・本文を表示する。本文が取れたら true。
     */
    private function call1(string $key, string $model, int $timeout, ?array $thinking): bool
    {
        $generation = ['maxOutputTokens' => 200, 'temperature' => 0.7];
        if ($thinking !== null) {
            $generation['thinkingConfig'] = $thinking;
        }
        $start = microtime(true);
        try {
            $response = Http::withHeaders(['x-goog-api-key' => $key])->timeout($timeout)->acceptJson()->asJson()
                ->post(config('repace.encouragement.endpoint')."/{$model}:generateContent", [
                    'contents' => [['parts' => [['text' => '次の数値だけを根拠に、日本語の敬体で、100文字以内の労いの文を1つだけ書いてください。記録した日数: 5日']]]],
                    'generationConfig' => $generation,
                ]);
        } catch (Throwable $e) {
            $this->error('通信エラー: '.$e::class.' / '.mb_substr($e->getMessage(), 0, 200).sprintf('（%.1f 秒）', microtime(true) - $start));

            return false;
        }

        $this->line(sprintf('HTTP %d（%.1f 秒）', $response->status(), microtime(true) - $start));
        if (! $response->successful()) {
            $this->error('google_status: '.$response->json('error.status').' / '.mb_substr((string) $response->json('error.message'), 0, 300));

            return false;
        }
        $text = $response->json('candidates.0.content.parts.0.text');
        $this->line('考えたトークン数: '.($response->json('usageMetadata.thoughtsTokenCount') ?? '-'));
        $this->line('finishReason: '.($response->json('candidates.0.finishReason') ?? '-'));
        $this->line('本文: '.(is_string($text) ? $text : '（なし）'));

        return is_string($text);
    }
}
