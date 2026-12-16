# syntax=docker/dockerfile:1

# ---------------------------------------------------------------
# Stage 1 — Composer dependencies (dev packages excluded)
# ---------------------------------------------------------------
FROM composer:2 AS vendor

WORKDIR /app

COPY composer.json composer.lock ./

RUN composer install \
        --no-dev \
        --no-interaction \
        --no-progress \
        --prefer-dist \
        --no-scripts \
        --no-autoloader \
        --ignore-platform-reqs

COPY . .

RUN composer dump-autoload \
        --no-dev \
        --optimize \
        --classmap-authoritative \
        --no-scripts

# ---------------------------------------------------------------
# Stage 2 — PHP-FPM runtime (php:8.4-fpm-alpine includes curl,
# dom, fileinfo, mbstring, openssl, pdo, sqlite, xml, etc.)
# ---------------------------------------------------------------
FROM php:8.4-fpm-alpine AS runtime

# Iranian deployments can override this build arg with a faster Alpine mirror.
ARG ALPINE_MIRROR=https://mirror.arvancloud.ir/alpine
RUN sed -i \
        -e "s#https://dl-cdn.alpinelinux.org/alpine#${ALPINE_MIRROR}#g" \
        -e "s#http://dl-cdn.alpinelinux.org/alpine#${ALPINE_MIRROR}#g" \
        -e "s#https://cdn.alpinelinux.org#${ALPINE_MIRROR}#g" \
        -e "s#http://cdn.alpinelinux.org#${ALPINE_MIRROR}#g" \
        /etc/apk/repositories \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_mysql \
        bcmath \
        opcache \
        pcntl

WORKDIR /var/www/html

COPY --from=vendor /app/vendor ./vendor
COPY . .

COPY docker/php.ini /usr/local/etc/php/conf.d/99-app.ini
COPY docker/opcache.ini /usr/local/etc/php/conf.d/99-opcache.ini
COPY docker/entrypoint.sh /usr/local/bin/app-entrypoint

RUN chmod +x /usr/local/bin/app-entrypoint \
    && mkdir -p \
        storage/app/private \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache \
    && php artisan package:discover --ansi \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 9000

ENTRYPOINT ["app-entrypoint"]
CMD ["php-fpm"]
