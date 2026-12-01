<?php

declare(strict_types=1);

use App\Http\Controllers\Activity\DeleteDayController;
use App\Http\Controllers\Activity\RecordedDaysController;
use App\Http\Controllers\Activity\SaveController;
use App\Http\Controllers\ActivityPreset\DestroyController;
use App\Http\Controllers\ActivityPreset\IndexController;
use App\Http\Controllers\ActivityPreset\StoreController;
use App\Http\Controllers\Auth\CurrentUserController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\Auth\ResetPasswordController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\Summary\SaveController as SaveSummaryController;
use App\Http\Controllers\User\ActivateController;
use App\Http\Controllers\User\DoctorMemoController;
use App\Http\Controllers\User\SettingsShowController;
use App\Http\Controllers\User\SettingsUpdateController;
use App\Http\Controllers\Week\ConfirmController;
use App\Http\Controllers\Week\EncouragementController;
use App\Http\Controllers\Week\NotesController;
use App\Http\Controllers\Week\ShowController;
use App\Http\Controllers\Week\UnconfirmController;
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
    // A-07 パスワード再設定（メールアドレス・ユーザー名の一致が条件。メールごと・IP ごとに 1 分 5 回まで）
    Route::post('/password/reset', ResetPasswordController::class)->middleware('throttle:password-reset')->name('password.reset');
});

// A-03 ログアウト・A-04 ユーザー情報（未ログインは 401）
Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('/logout', LogoutController::class)->name('logout');
    Route::get('/user', CurrentUserController::class)->name('user');

    // R-01 週の取得、R-02 行動記録の保存（過去日のコピー F-13 も同じ）、R-08 行動がある日の一覧
    Route::get('/weeks/{date}', ShowController::class)->name('weeks.show');
    Route::put('/days/{date}/activities', SaveController::class)->name('days.activities.save');
    Route::get('/activity-days', RecordedDaysController::class)->name('activity-days');

    // R-03 サマリーの保存、R-06 日の削除
    Route::patch('/days/{date}/summary', SaveSummaryController::class)->name('days.summary.save');
    Route::delete('/days/{date}', DeleteDayController::class)->name('days.destroy');

    // R-04 週の目標・所感、R-07 週の確定、R-10 確定の解除、R-09 労いメッセージ（確定済みの週のみ。1分に5回まで）
    Route::put('/weeks/{start_date}/notes', NotesController::class)->name('weeks.notes');
    Route::post('/weeks/{start_date}/confirm', ConfirmController::class)->name('weeks.confirm');
    Route::post('/weeks/{start_date}/unconfirm', UnconfirmController::class)->name('weeks.unconfirm');
    Route::post('/weeks/{start_date}/encouragement', EncouragementController::class)->middleware('throttle:encouragement')->name('weeks.encouragement');

    // S-02 週開始曜日の取得（W-04）、S-01 設定、A-05 アクティベーション（1分に5回まで）、A-06 診察メモ
    Route::get('/user/settings', SettingsShowController::class)->name('user.settings.show');
    Route::patch('/user/settings', SettingsUpdateController::class)->name('user.settings.update');
    Route::patch('/user/activate', ActivateController::class)->middleware('throttle:activation')->name('user.activate');
    Route::put('/user/doctor-memo', DoctorMemoController::class)->name('user.doctor-memo');

    // R-05 選択肢の一覧、P-01 追加、P-02 削除
    Route::get('/activity-presets', IndexController::class)->name('activity-presets.index');
    Route::post('/activity-presets', StoreController::class)->name('activity-presets.store');
    Route::delete('/activity-presets/{id}', DestroyController::class)->name('activity-presets.destroy');
});
