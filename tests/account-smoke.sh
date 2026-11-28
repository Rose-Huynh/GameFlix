#!/usr/bin/env bash
# Run from any directory after building the executable JAR with Java 21.
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1
unset ADMIN_USERNAME ADMIN_EMAIL ADMIN_PASSWORD
cd "$(dirname "$0")/.."
jar="$PWD/target/GameFlix-0.0.1-SNAPSHOT.jar"
test -f "$jar"
work=$(mktemp -d)
db="gameflix-account-test-$$"
app_pid=
stop_app() {
    if [[ -n "$app_pid" ]]; then
        kill "$app_pid" 2>/dev/null || true
        wait "$app_pid" 2>/dev/null || true
        app_pid=
    fi
}
cleanup() {
    stop_app
    docker rm -fv "$db" >/dev/null 2>&1 || true
    rm -rf "$work"
}
trap cleanup EXIT

password=$(openssl rand -hex 24)
signing_key=$(openssl rand -base64 32)
export MYSQL_ROOT_PASSWORD="$password" MYSQL_PASSWORD="$password" MYSQL_USER=gameflix MYSQL_DATABASE=gameflix
docker run --rm --name "$db" -d -p 127.0.0.1::3306 \
    -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE -e MYSQL_USER -e MYSQL_PASSWORD mysql:8.4 >/dev/null
db_port=$(docker port "$db" 3306/tcp | cut -d: -f2)
sql() {
    MYSQL_PWD="$password" docker exec -i -e MYSQL_PWD "$db" mysql -h 127.0.0.1 -ugameflix gameflix "$@"
}
for attempt in {1..45}; do
    if sql -e 'SELECT 1' >/dev/null 2>&1; then break; fi
    sleep 1
done
sql <<'SQL'
CREATE TABLE users (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_name VARCHAR(255),
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    CONSTRAINT uk_users_email UNIQUE (email)
);
INSERT INTO users (user_name, email, password)
VALUES ('Legacy name', 'legacy@example.com', '$2y$04$mkaREo/un4JcWmv7ct/7euiQ5cwgUvpLKsaKeTJqu6BNeru/067J.');
CREATE TABLE games (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL, genre VARCHAR(32) NOT NULL, description VARCHAR(4000) NOT NULL,
    cover_url VARCHAR(2048), banner_url VARCHAR(2048), added_at DATETIME(6) NOT NULL,
    popularity INT NOT NULL, featured BOOLEAN NOT NULL
);
INSERT INTO games (title, genre, description, banner_url, added_at, popularity, featured)
VALUES ('Orbit Test', 'Action, RPG', 'Integration test game.', '/assets/hero.jpg', UTC_TIMESTAMP(6), 10, true),
       ('Untitled Course', 'Sports', 'Legacy game without platforms.', NULL, UTC_TIMESTAMP(6), 2, false);
SQL

start_app() {
    : > "$work/app.log"
    (
        cd "$work"
        SPRING_DATASOURCE_URL="jdbc:mysql://127.0.0.1:$db_port/gameflix?allowPublicKeyRetrieval=true&sslMode=DISABLED" \
        SPRING_DATASOURCE_USERNAME=gameflix SPRING_DATASOURCE_PASSWORD="$password" APP_JWT_SECRET="$signing_key" \
        exec "${JAVA_HOME:+$JAVA_HOME/bin/}java" -jar "$jar" --server.address=127.0.0.1 --server.port=0
    ) >> "$work/app.log" 2>&1 &
    app_pid=$!
    local app_port
    for attempt in {1..30}; do
        app_port=$(sed -nE 's/.*Tomcat started on port ([0-9]+).*/\1/p' "$work/app.log" | tail -1)
        if [[ -n "$app_port" ]]; then
            export BASE="http://127.0.0.1:$app_port"
            return
        fi
        if ! kill -0 "$app_pid" 2>/dev/null; then break; fi
        sleep 1
    done
    tail -45 "$work/app.log"
    return 1
}
start_app
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM users WHERE account_role = 'ADMIN'")" = 0
sql <<'SQL'
INSERT INTO game_platforms (game_id, platform) VALUES (1, 'PC'), (1, 'PlayStation 5');
SQL
python3 tests/account-smoke.py
python3 tests/subscription-smoke.py
sql -e "UPDATE users SET account_role = 'SUPPORT' WHERE email = 'legacy@example.com'"
python3 tests/support-smoke.py
sql <<'SQL'
UPDATE user_subscriptions SET start_date = UTC_DATE() - INTERVAL 1 MONTH, next_billing_date = UTC_DATE()
WHERE status IN ('CANCELED', 'ACTIVE');
UPDATE user_subscriptions SET end_date = UTC_DATE() WHERE status = 'CANCELED';
UPDATE subscription_plans SET available = false WHERE id = 'premium';
SQL
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM users WHERE email = 'updated@example.com' AND account_role = 'USER' AND terms_accepted_at IS NOT NULL AND password LIKE '{bcrypt}%'")" = 1
stop_app
start_app
python3 tests/account-smoke.py restart
python3 tests/subscription-smoke.py restart
python3 tests/support-smoke.py restart
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM user_subscriptions WHERE status='EXPIRED'")" = 4
sql -e "UPDATE subscription_plans SET available = true WHERE id = 'premium'"
stop_app
export TEST_ADMIN_PASSWORD=$(openssl rand -hex 24)
export ADMIN_USERNAME=admin_smoke ADMIN_EMAIL=admin-smoke@example.com ADMIN_PASSWORD="$TEST_ADMIN_PASSWORD"
start_app
initialized=
for attempt in {1..20}; do
    initialized=$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM admin_initialization WHERE completed_at IS NOT NULL")
    if [[ "$initialized" == 1 ]]; then break; fi
    sleep 1
done
test "$initialized" = 1
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM users WHERE email = 'admin-smoke@example.com' AND username = 'admin_smoke' AND account_role = 'ADMIN' AND suspended = false AND password LIKE '{bcrypt}%'")" = 1
python3 tests/admin-smoke.py
stop_app
export ADMIN_USERNAME=ignored_admin ADMIN_EMAIL=ignored-admin@example.com ADMIN_PASSWORD=$(openssl rand -hex 24)
start_app
python3 tests/admin-smoke.py restart
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM users WHERE account_role = 'ADMIN'")" = 1
test "$(sql --batch --skip-column-names -e "SELECT COUNT(*) FROM users WHERE email = 'ignored-admin@example.com'")" = 0
unset ADMIN_USERNAME ADMIN_EMAIL ADMIN_PASSWORD
if [[ "${GAMEFLIX_BROWSER_TEST:-0}" == 1 ]]; then node tests/account-browser.mjs; fi
