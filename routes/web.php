<?php

use Illuminate\Support\Facades\Route;

// クロージャを使わない（本番の php artisan route:cache は、クロージャのルートがあると失敗するため）
Route::view('/', 'welcome');
