#!/bin/sh
# 本番コンテナの起動スクリプト（Render）。
# 1) PORT で待ち受ける設定にする  2) 必須の環境変数を確かめる  3) 設定・ルートをキャッシュする
# 4) migrate --force（TiDB が起きるのを待つため、失敗したら数回やり直す）  5) Apache を前面で起動する
# 環境変数は起動時に決まる（Render の管理画面から渡る）ため、キャッシュはイメージのビルド時ではなくここで作る。
set -eu

cd /var/www/html
export PORT="${PORT:-10000}"

if [ -z "${APP_KEY:-}" ]; then
  echo "APP_KEY が未設定です。Render の環境変数に設定してください（php artisan key:generate --show で作れます）。" >&2
  exit 1
fi

php artisan config:cache
php artisan route:cache
php artisan event:cache
php artisan view:cache

tries=0
until php artisan migrate --force; do
  tries=$((tries + 1))
  if [ "$tries" -ge 5 ]; then
    echo "migrate が ${tries} 回失敗しました。DB の接続設定（DB_*・MYSQL_ATTR_SSL_CA）を確認してください。" >&2
    exit 1
  fi
  echo "migrate をやり直します（${tries}/5）…" >&2
  sleep 5
done

exec apache2-foreground
