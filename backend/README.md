# Wahdan Motors — Backend (Laravel)

Laravel API + session auth + SQLite — the sole backend for the frontend.
Cookie session auth, `GET /api/auth/csrf/` → `X-CSRFToken` header,
trailing slashes, DRF-style shapes/pagination kept for frontend compatibility.

## Run locally

Requirements: PHP 8.3+ with `pdo_sqlite`, Composer (`php C:\Users\dell\composer\composer.phar`
on this machine), Node for the frontend.

```powershell
# backend (terminal 1) — port 8001 matches frontend/vite.config.js proxy
cd backend
php artisan migrate --seed   # first time only; creates database/database.sqlite
php artisan serve --host=127.0.0.1 --port=8001

# frontend (terminal 2)
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open http://127.0.0.1:5173 — Vite proxies `/api` and `/uploads` to Laravel.

Admin login (seeded): username `admin`, role `admin`. The first `db:seed` takes the
password from `ADMIN_INITIAL_PASSWORD` in `.env`; if that is empty it generates a random
one and prints it once in the terminal — save it, then change it from the account page.
Re-seeding never resets the admin password.

More users are added from the dashboard → المستخدمين. An `admin` can do everything; a
`staff` user only opens the sections picked for them. `app/Support/Permissions.php` maps every
`/api/admin/` path to a section, and a path missing from it is admin-only. The first admin is
the site owner (`users.is_owner`): nobody else can edit, disable or delete that account.
Changing a password signs that user out on every other device (`KeepSessionValid`).

Forgot password (`/forgot-password`): enter the account email → receive a 6-digit
code by email (valid 10 minutes, hashed at rest, limited attempts) → verify →
set and confirm a new password. The admin email must be a real inbox: locally
`MAIL_MAILER=log` (codes land in `storage/logs/laravel.log`); on the host set
`MAIL_MAILER=smtp` with `MAIL_HOST` / `MAIL_USERNAME` / `MAIL_PASSWORD` /
`MAIL_FROM_ADDRESS` in `.env`.

## Single-place serving (no Vite)

Laravel can serve the built frontend itself (same origin, one folder to upload):

```powershell
cd frontend && npm run build
# then either keep ../frontend next to backend/ (SPA fallback reads ../frontend/dist),
# or copy frontend/dist/* into backend/public/ before deploying backend/ alone.
cd ../backend && php artisan serve --host=127.0.0.1 --port=8001   # http://127.0.0.1:8001/
```

Uploaded gallery images are stored in `public/uploads/gallery/` (disk `uploads`,
no `storage:link` needed). SQLite file: `database/database.sqlite`, ensure writable.

## Deploying to production

1. `cp .env.example .env`, then `php artisan key:generate`. Keep `APP_ENV=production`,
   `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true` (site must be on HTTPS) and set
   `APP_URL` to the real domain (used for canonical links, `sitemap.xml`, shared links).
2. `composer install --no-dev --optimize-autoloader`
3. `touch database/database.sqlite` (make `database/`, `storage/`, `bootstrap/cache/`
   and `public/uploads/` writable by the web server), then
   `php artisan migrate --force --seed` (set `ADMIN_INITIAL_PASSWORD` first, or copy the
   printed one).
4. `cd ../frontend && npm ci && npm run build` — keep `frontend/dist` next to `backend/`.
   Laravel serves the SPA and injects per-page SEO tags, `robots.txt` and `sitemap.xml`;
   don't copy `dist/index.html` into `public/`, or the web server would serve it raw and
   skip the SEO tags.
5. `php artisan config:cache && php artisan route:cache && php artisan view:cache`
6. Point the web root at `backend/public`. Set real SMTP (`MAIL_*`) for password resets
   and replace the placeholder location/phone from the admin panel → الموقع.
7. Back up `database/database.sqlite` and `public/uploads/` regularly.

Login is limited to 5 tries/minute per username and IP, public bookings to 5/minute and
20/hour per IP.

## WhatsApp

- Set `CALLMEBOT_APIKEY` (+ `CALLMEBOT_PHONE`) in `.env` for owner notifications
  on new bookings/customers and the admin "send direct" buttons.
- Optionally set `WHATSAPP_API_URL` + `WHATSAPP_TOKEN` for an official provider;
  it takes precedence for `/api/admin/send-whatsapp/`.

## Tests

```powershell
php artisan test   # API contract, add-ons, SEO and list query-count tests in tests/Feature/
```
