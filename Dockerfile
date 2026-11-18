# 本番用イメージ（Render の Web Service［Docker ランタイム］用。PHP 8.5 + Apache）。
# 開発用（docker/php/Dockerfile。php-fpm と nginx を別コンテナで動かす）とは別物。
# Render は1つのコンテナで HTTP を受けるため、Apache（mod_php）で1コンテナにまとめている。
# 起動の流れは docker/production/start.sh（PORT で待ち受け → キャッシュ → migrate → Apache）。
FROM php:8.5-apache

COPY --from=ghcr.io/mlocati/php-extension-installer /usr/bin/install-php-extensions /usr/local/bin/
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# ca-certificates: TiDB への TLS 接続のルート証明書（/etc/ssl/certs/ca-certificates.crt。MYSQL_ATTR_SSL_CA に指定）
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git unzip \
    && rm -rf /var/lib/apt/lists/* \
    && install-php-extensions pdo_mysql zip intl bcmath opcache \
    && a2enmod rewrite headers \
    && a2dismod -f autoindex status \
    # 標準の ports.conf の「Listen 80」を消す（待ち受けは docker/production/apache.conf の PORT だけにする）
    && sed -i 's/^Listen 80$//' /etc/apache2/ports.conf

COPY docker/production/php.ini /usr/local/etc/php/conf.d/zz-app.ini
COPY docker/production/apache.conf /etc/apache2/sites-available/000-default.conf
COPY docker/production/mpm_prefork.conf /etc/apache2/mods-available/mpm_prefork.conf
COPY docker/production/start.sh /usr/local/bin/start.sh

WORKDIR /var/www/html

# 依存だけを先に入れる（アプリのコードを変えても、この層はキャッシュが効く）
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY . .
RUN composer dump-autoload --no-dev --optimize --no-interaction \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod +x /usr/local/bin/start.sh

# Render が PORT を渡す（既定 10000）。ローカルで試すときは -e PORT=... で変えられる
ENV PORT=10000 \
    APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr
EXPOSE 10000

CMD ["/usr/local/bin/start.sh"]
