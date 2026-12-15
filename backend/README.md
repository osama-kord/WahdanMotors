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

Admin login (seeded): username `admin` / password `admin1234`, role `admin`.
Self-registered users get role `staff` (bookings/customers/reminders/favorites only;
services/gallery/locations are admin-only). Re-seeding never resets the admin password.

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

## WhatsApp

- Set `CALLMEBOT_APIKEY` (+ `CALLMEBOT_PHONE`) in `.env` for owner notifications
  on new bookings/customers and the admin "send direct" buttons.
- Optionally set `WHATSAPP_API_URL` + `WHATSAPP_TOKEN` for an official provider;
  it takes precedence for `/api/admin/send-whatsapp/`.

## Tests

```powershell
php artisan test   # contract tests: tests/Feature/ApiContractTest.php
```
