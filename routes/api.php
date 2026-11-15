<?php

declare(strict_types=1);

use App\Http\Controllers\Activity\RecordedDaysController;
use App\Http\Controllers\Activity\SaveController;
use App\Http\Controllers\ActivityPreset\DestroyController;
use App\Http\Controllers\ActivityPreset\IndexController;
use App\Http\Controllers\ActivityPreset\StoreController;
use App\Http\Controllers\Auth\CurrentUserController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\Week\ShowController;
use App\Http\Middleware\RejectAuthenticated;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API ルート（/api/v1）
|--------------------------------------------------------------------------
|
| bootstrap/app.php で、接頭辞 api/v1 と Sanctum の SPA 認証（statefulApi）を設定している。
| エンドポイントの一覧は設計書 5.1。ID は設計書の表と同じ（A: 認証、H: ヘルスチェック）。
| 週の取得・記録の保存などのエンドポイント（R-01 以降）は、機能の実装で追加する。
|
*/

// H-01 ヘルスチェック（認証不要。Render のスリープ復帰の確認用）
Route::get('/health', HealthController::class)->name('health');

// A-01 登録・A-02 ログイン（ログイン済みは 403）
Route::middleware(RejectAuthenticated::class)->group(function (): void {
    Route::post('/register', RegisterController::class)->name('register');
    Route::post('/login', LoginController::class)->name('login');
});

// A-03 ログアウト・A-04 ユーザー情報（未ログインは 401）
Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('/logout', LogoutController::class)->name('logout');
    Route::get('/user', CurrentUserController::class)->name('user');

    // R-01 週の取得、R-02 行動記録の保存（過去日のコピー F-13 も同じ）、R-08 行動がある日の一覧
    Route::get('/weeks/{date}', ShowController::class)->name('weeks.show');
    Route::put('/days/{date}/activities', SaveController::class)->name('days.activities.save');
    Route::get('/activity-days', RecordedDaysController::class)->name('activity-days');

    // R-05 選択肢の一覧、P-01 追加、P-02 削除
    Route::get('/activity-presets', IndexController::class)->name('activity-presets.index');
    Route::post('/activity-presets', StoreController::class)->name('activity-presets.store');
    Route::delete('/activity-presets/{id}', DestroyController::class)->name('activity-presets.destroy');
});
