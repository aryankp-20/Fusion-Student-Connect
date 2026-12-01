# Fusion Student Connect
React + TypeScript + Tailwind + Supabase (Auth email + password, Postgres + RLS, Storage).

## Local setup
1. Create a Supabase project. SQL Editor -> run `001_schema.sql`, then `002_manual_branch_section.sql`, then `003_hardening_features.sql` (in that order, once each).
2. Authentication -> Providers -> Email: enabled. For temporary testing turn OFF "Confirm email" so new users can log in immediately. Optionally raise the minimum password length (the app enforces 8).
3. Authentication -> SMTP: optional for testing, but REQUIRED for Forgot Password to work for general users (Supabase's built-in sender only emails project team members and is rate-limited). Without SMTP, an administrator resets passwords in Supabase -> Authentication -> Users.
4. `cp .env.example .env`, fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Project Settings -> API). Social URLs are prefilled and editable.
5. `npm install && npm run dev`.

## Admin
There is no admin signup in the app. The admin account already exists in Supabase Auth. Open `/admin`, the email is prefilled (from `VITE_ADMIN_EMAIL`), enter the password and log in; you are redirected to `/admin/dashboard`. Admin rights come from the `user_roles` table (checked by `is_admin()` and enforced by RLS), not from the UI. Old `/#admin` links redirect to `/admin`. To set/reset the admin password without email, run in the SQL Editor: `update auth.users set encrypted_password = crypt('NEW_PASSWORD', gen_salt('bf')) where email = 'ADMIN_EMAIL';`

## Deploy
Vercel or Netlify: build `npm run build`, output `dist`, set the same VITE_* env vars (including VITE_ADMIN_EMAIL). `vercel.json` and `public/_redirects` make /admin work on refresh. In Supabase -> Auth -> URL Configuration set Site URL to your domain. HTTPS is provided by the host. Enable daily backups in Supabase (Pro plan) or schedule `pg_dump`.

## Not included yet
Email notifications/reminders (needs an Edge Function + cron), profile editing (students cannot edit their own profile under current RLS), image preview and upload progress bar, per-announcement read/unread, realtime push (the feed refreshes every 8s), question categories.
