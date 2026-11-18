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

# DB_CONNECTION が未設定だと、Laravel の既定の sqlite（コンテナ内のファイル）に migrate し、
# 書き込めないまま動いてしまう（TiDB の設定は使われない）。本番は mysql（TiDB は MySQL 互換）だけを許す。
if [ "${DB_CONNECTION:-}" != "mysql" ]; then
  echo "DB_CONNECTION が mysql ではありません（現在: ${DB_CONNECTION:-未設定}）。未設定だと sqlite になり、TiDB に保存されません。DB_CONNECTION=mysql と DB_HOST・DB_PORT・DB_DATABASE・DB_USERNAME・DB_PASSWORD・MYSQL_ATTR_SSL_CA を設定してください。" >&2
  exit 1
fi

# TLS の CA 証明書が実在しないと、TiDB に接続できず migrate が失敗する（パスの書き間違いに早く気づくため）
if [ -n "${MYSQL_ATTR_SSL_CA:-}" ] && [ ! -f "$MYSQL_ATTR_SSL_CA" ]; then
  echo "MYSQL_ATTR_SSL_CA のファイルがありません: ${MYSQL_ATTR_SSL_CA}。/etc/ssl/certs/ca-certificates.crt を指定してください。" >&2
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
