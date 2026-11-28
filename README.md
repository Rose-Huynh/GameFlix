# GameFlix Prototype

Java 21, Spring Boot 3.5, Spring Security, Spring Data JPA, and MySQL.

## Setup

To run the API and MySQL with Docker, use the local `.env` file and run:

```sh
docker compose up --build -d
```

The homepage and API are available at `http://127.0.0.1:8080` (or the `APP_PORT` in `.env`).
Compose reads `.env` automatically; keep it private. Database data persists in
the `mysql_data` volume. Stop the containers with `docker compose down`.

For a local Java setup, follow the instructions below.

Use JDK 21 and a running MySQL server on port 3306.

In MySQL Workbench, create the database:

```sql
CREATE DATABASE IF NOT EXISTS gameflix;
```

Copy `application.properties.example` to the ignored root file
`application-local.properties`. Use your existing local MySQL account, or create
a dedicated account with access to `gameflix`. Replace the copied file's database
credentials and signing-key placeholders with these settings for the root setup;
keep its lifetime and front-end origin settings:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/gameflix
spring.datasource.username=root
spring.datasource.password=${MYSQL_PASSWORD}
app.jwt.secret=${JWT_SECRET}
```

Set `MYSQL_PASSWORD` to your MySQL root password and `JWT_SECRET` to the output
of `openssl rand -base64 32`, without surrounding quotes or extra whitespace.
In IntelliJ, put them in the GameFlix run configuration's environment variables,
set its working directory to the project root, and run `GameFlixApplication`.

For terminal use, set/export those variables in that terminal separately;
IntelliJ run-configuration variables do not carry over. Then run from the project
root with JDK 21 selected:

```sh
./mvnw spring-boot:run
```

Never commit real credentials or keys. A successful start logs
`Started GameFlixApplication` without database connection or schema errors.

Open [GameFlix](http://localhost:8080/) after Spring Boot starts. If you run
an existing Docker deployment, rebuild it with the Compose command above to pick
up the latest app. For Docker, use [127.0.0.1:8080](http://127.0.0.1:8080/) to
reach the IPv4 port published by Compose. Hibernate applies additive schema
updates at startup using `ddl-auto=update`.

## Verify the homepage

- Open the homepage and resize the browser to test the mobile menu, genre
  navigation, and responsive card grid.
- A fresh catalog has no game records. To check the populated layout, insert
  your own records into `games` using MySQL Workbench. Supply `title`, `genre`,
  `description`, `added_at` (UTC), `popularity`, and `featured`. The optional
  `cover_url` and `banner_url` fields accept HTTP(S) URLs and same-origin paths.
  Mark a game as featured to verify the hero. Save games from separate accounts
  to check that Popular Games ranks them by favorites. Add one row per supported platform to
  `game_platforms` using that game's ID, for example:

  ```sql
  INSERT INTO game_platforms (game_id, platform)
  VALUES (1, 'PC'), (1, 'PlayStation 5');
  ```

  Open the game details page to check the platform labels.
- Use the search icon or a genre link, then open a game card. Create an account
  and sign in, save a game, reload, and open My Favorites. Sign out and sign in
  with a second account to confirm its favorites are independent.
- Open Subscription to compare the three plans. Sign in, select a plan, review
  the simulated price and dates, and confirm. My Account displays the current
  status. Return to Subscription to change or cancel the plan and view its history.
- Open Customer Support from the profile menu, footer, or My Tickets sidebar.
  Submit a request and use the list controls to search or filter it. My Account
  counts Open, In Progress, and Awaiting Customer Response tickets.
- Actual billing, email verification, and an admin interface remain future work.

## Endpoints

Testing this API confirms that registration stores password hashes, login accepts
valid credentials and rejects incorrect ones, and protected profiles require a
valid token. Testing both success and failure cases helps catch security issues
and verifies that each endpoint returns the expected response.

Register with this JSON shape:

```json
{
  "profile": {
    "firstName": "Alex",
    "lastName": "Tester",
    "username": "alex_tester",
    "email": "assignment1@example.com"
  },
  "password": "password123!",
  "confirmPassword": "password123!",
  "acceptTerms": true
}
```

New passwords require 12–64 characters and at most 72 UTF-8 bytes. Existing
accounts can still use the same login JSON, with only `email` and `password`.

| Endpoint | Responses |
|---|---|
| POST `/api/auth/register` | 201 created, 400 invalid fields, 409 duplicate email or username |
| POST `/api/auth/login` | 200 with JWT, 401 invalid credentials |
| GET `/api/users/me` | 200 with the caller's profile and favorites count, 401 without a valid session |
| PUT `/api/users/me` | 200 with the saved profile, 400 invalid fields or incorrect current password, 409 duplicate email or username |
| PUT `/api/users/me/password` | 204 after password change, 400 invalid fields or incorrect current password |

Profile updates take the object shown under `profile` above, with optional
`dateOfBirth` (YYYY-MM-DD), `country`, `avatar`, `biography`, `platforms`,
and `genres`. Send the complete editable profile on update. Email changes
also require `currentPassword`. To remove an avatar, send `null`. Uploads
accept PNG or JPEG data URLs up to 512 KB and 1024 × 1024 pixels. Password
changes take `currentPassword`, `password`, and `confirmPassword`. Account
validation errors return a `fields` map keyed by input name.

The homepage also uses these endpoints:

| Endpoint | Access and behavior |
|---|---|
| GET `/api/games` | Public catalog. Use `?sort=popular` to rank by total favorites. |
| GET `/api/games/{id}` | Public game details with a platform array, or 404 |
| GET `/api/users/me/favorites` | Signed-in user’s saved game IDs |
| PUT `/api/users/me/favorites/{gameId}` | Save a game for the signed-in user |
| DELETE `/api/users/me/favorites/{gameId}` | Remove a game for the signed-in user |

In Postman, use the login response's `token` under Authorization → Bearer Token
for `/api/users/me`; this GET request has no body. Save requests in a collection
and export it with a `{{token}}` placeholder instead of a live token.

## Subscription API

| Endpoint | Behavior |
|---|---|
| GET `/api/subscriptions/plans` | List available plans from MySQL |
| GET `/api/subscriptions/plans/{id}/quote` | Return the current price and proposed dates |
| GET `/api/subscriptions/me` | Return the caller’s current status and subscription |
| POST `/api/subscriptions/me` | Activate a subscription |
| PUT `/api/subscriptions/me` | Change the active plan |
| POST `/api/subscriptions/me/cancel` | Cancel the active subscription |
| GET `/api/subscriptions/me/history` | List the caller’s subscription records |

The `/me` routes require a bearer token. Activation and changes take `planId`,
`currentId` (null for a first subscription), and the quoted `startDate` and
`monthlyPrice` for confirmation. The server uses the database price and rejects
stale quotes or subscription IDs. Cancellation takes `currentId` and an optional
`reason` of up to 500 characters.

Periods use UTC calendar dates. A plan change starts a new month immediately and
ends the previous period. Cancellation preserves simulated access until the end
of the current period. Access expires on the displayed end date at midnight UTC.
There is no automatic renewal or payment processing. The library tiers, device
limits, favorites limits, cloud saves, and support benefits are proposed.

## Customer support

Sign in with a regular account at
[Customer Support](http://127.0.0.1:8080/?view=support). Create a ticket, view
its conversation, and send a reply. For local staff testing, create a second
account and promote **only that account** in your local MySQL database using
MySQL Workbench or the MySQL client. Replace the example email with the exact
email of your test staff account.

```sql
UPDATE users
SET account_role = 'SUPPORT'
WHERE email = 'support-test@example.com';
```

Sign in as the staff account and open
[Support Staff](http://127.0.0.1:8080/?view=support-staff). From the queue, open
the ticket, assign it to a staff member, change its priority, reply, and move
it to Awaiting Customer Response. Reply as the customer to return it to In
Progress. Staff can resolve or close a ticket and reopen a closed ticket.
Customers can confirm resolution and close a resolved ticket, or request
reopening to In Progress. Open, In Progress, and Awaiting Customer Response
tickets accept customer replies. Ticket detail responses include the conversation
and status history. File attachments and outbound email notifications are
outside this implementation.

### Support API

| Method and path | Behavior |
|---|---|
| GET `/api/support/tickets` | List the caller’s tickets |
| POST `/api/support/tickets` | Create a ticket using the caller’s identity |
| GET `/api/support/tickets/{id}` | Read an owned ticket and its conversation |
| POST `/api/support/tickets/{id}/messages` | Reply to an owned ticket |
| PUT `/api/support/tickets/{id}/status` | Confirm or reopen an owned resolved ticket |
| GET `/api/support/staff/tickets` | List all tickets and queue counts |
| GET `/api/support/staff/assignees` | List eligible support staff |
| GET `/api/support/staff/tickets/{id}` | Read a staff ticket and its conversation |
| POST `/api/support/staff/tickets/{id}/messages` | Send a staff reply |
| PUT `/api/support/staff/tickets/{id}/management` | Set priority and assignee |
| PUT `/api/support/staff/tickets/{id}/status` | Apply a permitted staff status change |

All support routes require a valid bearer token. Staff endpoints recheck the
stored role. Customer routes return 404 for tickets belonging to another user.
The profile API adds `unresolvedTickets` and a `supportStaff` capability flag.

## Admin Portal

The [Admin Portal](http://127.0.0.1:8080/?view=admin) is available to active
administrators. Use the shared **Sign In** form. Admins land in the Admin Portal,
support staff land in the Support Staff dashboard, and customers land on the
homepage. Customer sign-in started from plan selection returns to Subscription
Plans. An authenticated administrator can also open **Admin Portal** from the
profile menu. The admin **Support Tickets** section shows submissions from all customers.

### Initialize the first administrator

Set all three environment variables on the first startup. Use a username with
3–30 letters, digits, or underscores, a valid unused email, and a unique password
of 12–64 characters and at most 72 UTF-8 bytes.

- `ADMIN_USERNAME`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

**IntelliJ IDEA.** Open **Run → Edit Configurations**, select your
`GameFlixApplication` Spring Boot configuration, and add the three entries in
**Environment variables**. Run the configuration, sign in, and then remove the
bootstrap variables from that configuration. Keep the configuration containing
credentials local to your IDE.

**Docker Compose.** Add the three entries to your ignored local `.env` file
alongside the existing settings. Compose passes them only to the app service.
If a password contains dollar signs or backslashes, use a single-quoted value
in `.env` to prevent interpolation. Start the services with:

```sh
docker compose up --build -d
```

Sign in at [GameFlix](http://127.0.0.1:8080/). After verifying admin access,
remove the entries from `.env` and unset any exported copies. Recreate the
app container to remove its copy of the bootstrap environment:

```sh
docker compose up -d --force-recreate --no-deps app
```

An unset bootstrap leaves the database accounts alone. If an administrator
already exists or the database already records a completed initialization,
startup leaves the administrator credentials unchanged. Partial or invalid
configuration fails startup when initialization is still needed. Bootstrap also
rejects a username or email belonging to an existing account. MySQL stores the
administrator's BCrypt hash. The initialization marker contains a timestamp
and no credentials.

| Role | Capabilities |
|---|---|
| `USER` | Customer catalog, their own account, favorites, subscriptions, and tickets |
| `SUPPORT` | Customer access and the staff support queue |
| `ADMIN` | Staff support access plus catalog, account, subscription, feature, and audit administration |

Admin-managed suspensions and role changes revoke previous JWTs. A suspended
account cannot log in or access protected endpoints. Reactivation requires a
fresh login. Admins cannot suspend or change their own administrative role.
Privileged requests use the role and account state stored in MySQL.

### Admin API

| Method and path | Behavior |
|---|---|
| GET `/api/admin/dashboard` | Calculate totals, subscription distribution, and recent records |
| GET/POST `/api/admin/games` | List or create catalog entries |
| PUT `/api/admin/games/{id}` | Edit a game |
| PUT `/api/admin/games/{id}/availability` | Archive or restore a game |
| GET `/api/admin/users` | List accounts with current subscription status |
| GET/PUT `/api/admin/users/{id}` | View or edit permitted account information |
| PUT `/api/admin/users/{id}/access` | Set role and suspension state |
| GET `/api/admin/subscriptions` | List subscription records |
| GET/POST/PUT `/api/admin/subscriptions/users/{id}` | Review history, activate, or change plans |
| POST `/api/admin/subscriptions/users/{id}/cancel` | Cancel the current active subscription |
| GET `/api/admin/subscription-plans` | List all plans |
| PUT `/api/admin/subscription-plans/{id}` | Edit a plan while retaining historical terms |
| GET/PUT `/api/admin/features` | Read or save configurable customer feature availability |
| GET `/api/admin/activity-logs` | Read append-only audit records |

The public `GET /api/features` endpoint exposes availability flags only.
Customer-facing API operations enforce the matching flags. Turning off search
blocks API-provided title and genre searches while public browsing, if enabled,
still publishes catalog data. Existing ticket replies, login, account
management, and subscription cancellation remain available.

To verify locally, create a game and confirm that archiving and restoring
it changes public visibility. Use a separate regular account to test role
changes, suspension, and simulated subscription management. Toggle a feature
and review the results and logs in a second tab. The current admin lists
filter and paginate in the browser. Game artwork uses supplied image URLs.

## Security Choices

BCrypt stores passwords as salted hashes. Strength 12 makes guessing harder than
the minimum strength of 10 while keeping login practical. Hashes use a `{bcrypt}`
prefix; passwords are limited to 64 characters and 72 bytes to avoid truncation.

Signed JWTs expire after 15 minutes, limiting stolen-token use. The signing key
stays outside GitHub. The server checks signatures, expiration, issuer, and user
ID. Tokens contain no confidential data; their contents are readable, not encrypted.

Login errors use one generic message. CORS allows only the configured front-end
origin, initially `http://localhost:3000`. Protected requests require a bearer token.

## Database Structure and Updates

The original architecture planned User, Catalog, and Subscription services with
separate databases and an external payment service. This prototype serves the
homepage, user accounts, catalog, and favorites from one Spring Boot application
backed by MySQL.
Subscriptions are simulated. Payments remain future work.

The reference schema is in `src/main/resources/db/schema.sql`. The favorites
table has foreign keys to users and games and a unique user/game pair.
The account update adds nullable profile columns, a unique normalized
`username`, a regular-user role default, and registration and terms acceptance
timestamps. Older accounts keep their existing credentials and legacy
`user_name`. Their new profile fields can be filled in from My Account.
Unknown membership dates remain blank in MySQL. The `game_platforms` table
stores unique game/platform pairs without changing existing game records.
Hibernate also creates `subscription_plans` and `user_subscriptions`. The
startup seed inserts the three available plans and preserves existing plan
edits. Subscription rows reference the user and plan, store the agreed price as
a decimal, and retain history. A unique active-user key prevents duplicate
active periods. Expiration is recorded when subscription state or history is
read or a transition succeeds. The support migration adds `support_tickets`
and `ticket_events`, preserving existing records.
The admin migration adds suspension and session-version columns to users,
availability and release date to games, subscription terms snapshots, and the
`feature_settings`, `admin_activity`, and `admin_initialization` tables. Existing games start available.
Existing subscription terms are copied before their plan is first edited. Ticket numbers are derived
from database-generated IDs. Events preserve replies and status changes when
tickets are resolved or closed.

User columns formerly named `user_id`, `user_email`, and `password_hash` are now `id`, `email`, and
`password`; optional `user_name` remains. Authentication uses normalized email.
The supplied architecture diagram does not specify table columns; compare these
column changes with the separate Module 3 ERD before submission.

`password` is `VARCHAR(255)` and stores only hashes. The database constraint
`uk_users_email` enforces uniqueness; its violation produces HTTP 409.

```sql
SELECT id, email, password FROM gameflix.users;
```

## Application integration tests

Build with Java 21, then run the MySQL smoke test. It starts an isolated MySQL
container, seeds the previous schema, exercises the API, restarts the app, and
checks persistence, subscription expiration, support workflows, and admin bootstrap, authorization, and audit history.

```sh
./mvnw verify
bash tests/account-smoke.sh
```

With Node.js 22+ and Firefox installed, run the same test with browser checks for
form validation, photo previews, authenticated profile editing, password changes,
catalog search, game details, favorites, subscription activation and cancellation,
customer and staff ticket workflows, admin screens, feature availability, and responsive layouts.

```sh
GAMEFLIX_BROWSER_TEST=1 bash tests/account-smoke.sh
```

Set `FIREFOX_BIN` if Firefox is installed in a custom location.

## Test evidence

Testing is performed with Postman. Submit the exported collection and a separate
Word document containing endpoint success/failure screenshots and MySQL hash-storage evidence.

## AI assistance

OpenAI Codex assisted with implementation, configuration, and documentation.
All AI-assisted code and documentation are reviewed before submission to ensure
they are understood and meet the project requirements.
