#!/bin/sh
set -eu

APP_DIR="/var/www/html"
KEY_FILE="${APP_KEY_FILE:-/var/www/keys/app.key}"

cd "$APP_DIR"

log() {
    printf '[entrypoint] %s\n' "$*"
}

# 1) Writable directories (safe on a fresh named volume)
mkdir -p \
    storage/app/private \
    storage/app/public \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

# 2) Application key: prefer APP_KEY from environment, otherwise persist a generated key
if [ -z "${APP_KEY:-}" ]; then
    mkdir -p "$(dirname "$KEY_FILE")"
    if [ ! -s "$KEY_FILE" ]; then
        log "Generating application key in $KEY_FILE"
        php -r 'echo "base64:".base64_encode(random_bytes(32));' > "$KEY_FILE"
        chmod 600 "$KEY_FILE"
    fi
    APP_KEY="$(cat "$KEY_FILE")"
    export APP_KEY
fi

# 3) Wait for the database (SQLite needs no wait)
DB_CONNECTION="${DB_CONNECTION:-mysql}"
if [ "$DB_CONNECTION" != "sqlite" ]; then
    log "Waiting for database ${DB_HOST:-db}:${DB_PORT:-3306} ..."
    attempt=0
    until php -r '
        $driver = getenv("DB_CONNECTION") ?: "mysql";
        if ($driver === "pgsql") {
            $dsn = sprintf(
                "pgsql:host=%s;port=%s;dbname=%s",
                getenv("DB_HOST") ?: "db",
                getenv("DB_PORT") ?: "5432",
                getenv("DB_DATABASE") ?: "laravel"
            );
        } else {
            $dsn = sprintf(
                "mysql:host=%s;port=%s;dbname=%s",
                getenv("DB_HOST") ?: "db",
                getenv("DB_PORT") ?: "3306",
                getenv("DB_DATABASE") ?: "laravel"
            );
        }

        try {
            new PDO(
                $dsn,
                getenv("DB_USERNAME") ?: "root",
                getenv("DB_PASSWORD") ?: "",
                [PDO::ATTR_TIMEOUT => 2]
            );
            exit(0);
        } catch (Throwable $exception) {
            exit(1);
        }
    ' >/dev/null 2>&1; do
        attempt=$((attempt + 1))
        if [ "$attempt" -ge 60 ]; then
            log "Database is not reachable after 120 seconds; aborting."
            exit 1
        fi
        sleep 2
    done
    log "Database is ready."
fi

# 4) Migrations + production base / optional demo seeding
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    log "Running database migrations ..."
    php artisan migrate --force

    if [ "${AUTO_SEED:-false}" = "true" ]; then
        # Explicit opt-in only (testing/demo environments)
        users="$(php -r '
            require "vendor/autoload.php";
            $app = require "bootstrap/app.php";
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            echo App\Models\User::count();
        ' 2>/dev/null | tr -d "[:space:]" || true)"

        if [ "${users:-0}" = "0" ]; then
            log "AUTO_SEED=true and database is empty; seeding demo data ..."
            php artisan db:seed --force
        else
            log "Database already contains users; skipping demo seed."
        fi
    elif [ -n "${INITIAL_OWNER_EMAIL:-}" ] && [ -n "${INITIAL_OWNER_PASSWORD:-}" ]; then
        owners="$(php -r '
            require "vendor/autoload.php";
            $app = require "bootstrap/app.php";
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            echo App\Models\User::where("role", "owner")->count();
        ' 2>/dev/null | tr -d "[:space:]" || true)"

        if [ "${owners:-0}" = "0" ]; then
            log "Initializing production base (roles, departments, owner account) ..."
            INITIAL_OWNER_NAME="${INITIAL_OWNER_NAME:-مدیرعامل}" php artisan app:init-production --no-interaction
        else
            log "Production owner already exists; skipping initial setup."
        fi
    else
        log "No INITIAL_OWNER_* provided; skipping production initialization."
    fi
fi

# 5) Cache configuration, events, routes and views
log "Caching configuration, routes and views ..."
php artisan optimize

log "Starting: $*"
exec "$@"
