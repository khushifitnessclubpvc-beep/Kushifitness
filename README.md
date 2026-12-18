# Khushi Fitness custom backend

Custom Node.js replacement for the supplied n8n gym and dashboard workflows. Google Sheets remains the source of member, financial, attendance, booking and plan data. No npm packages are required. Node.js 24+ is required for built-in SQLite and fetch.

## Start locally

1. Copy `.env.example` to `.env` and fill in credentials. Set an admin password of at least 16 characters.
2. Put the Google service-account JSON in `credentials/google-service-account.json`. Enable Google Sheets API and share each spreadsheet with that account's `client_email` as Editor.
3. Enable Gmail API for your Google OAuth app. Supply client ID, client secret and a refresh token granted `https://www.googleapis.com/auth/gmail.send`. A Google account password is not used.
4. Set a Gemini API key and a model available to your account. Set WhatsApp access token, phone-number ID, supported API version, and admin recipient. For outbound notifications outside a customer-service session, configure an approved template with one body text parameter; free text requires an open session.
5. Prepare sheet tabs and headers below, then run `npm run check:setup`. Use `npm run check:setup -- --live` for read-only Sheet header and Gmail authorization checks. Run `npm test` and `npm start` from this folder.
6. Visit http://localhost:3000 and enter the admin username/password in the browser prompt. Operations forms are at `/manage`.
7. After checking integrations, set `ENABLE_SCHEDULER=true` and restart. Reminders run at/after 10 AM Asia/Karachi once per date, with catch-up after a restart that day. Reports refresh every five hours when scheduling is enabled. Notification queue processing runs every 30 seconds regardless of that flag.

The original dashboard remains untouched in the sibling `Dash-Borad` folder. This project serves a copy with same-origin custom API endpoints and a link to operations forms. It checks save errors and renders reports as plain text to prevent injected HTML.

## Sheet tabs

IDs from the exported workflows are already in `.env.example`; confirm these are the live sheets you want to use. Tabs must already exist. The backend reads header names, preserves their order, and refuses writes when required columns are missing. It never creates or rewrites headers automatically. Back up existing sheets before adding columns.

| Configuration | Required headers |
| --- | --- |
| MEMBERS / Members | Name, Phone, Email, Goal, SartDate, NextPaymentDate, PaymentStatus, Preferred Time, Fee, RollNumber, Plan, Notes |
| INCOME / Income | DATE, AMOUT, TYPE, DESCRIPTION |
| EXPENSES / Expenses | DATE, AMOUT, TYPE, DESCRIPTION |
| CLASSES / Class | ID, Name, Phone, Email, Date, Time, Goal |
| PLANS / Plans | ID, Name, Email, Date, Diet, Workout |
| ATTENDANCE / Attendance | Existing exported attendance headers; read-only input to analysis |

`SartDate` and `AMOUT` deliberately retain the original sheet spellings. Create `Plans` and add `Plan` / `Notes` to Members if missing. Fees use the exported prices: monthly 10,000; quarterly 24,000; six months 42,000; yearly 72,000 PKR. Dates are ISO YYYY-MM-DD. Monthly arithmetic clamps to the last valid day of the target month.

Registration starts Pending. Renewal records the selected renewal start date, updates next due date and marks the receipt Paid. It does **not** add an income entry: enter the receipt once through dashboard Income. Paid is a previous receipt; reminders use NextPaymentDate, and skip Inactive/Cancelled records. Reminders target due tomorrow and all overdue dates, once per member per Pakistan date. Bookings are recorded requests, with no class capacity or trainer availability validation.

## API

All application pages and endpoints require HTTP Basic authentication; `/health` is public. Browser calls use the same origin. `APP_ORIGIN` must match the public origin exactly for browser POST requests.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/dashboard-data | Four AI reports and deterministic financial KPIs for the last five days |
| POST | /api/add-transaction | `{type: "Income" or "Expense", Amount, Category, Description, Date}` |
| GET / POST | /api/members | List or register; registration fields shown in `/manage` |
| POST | /api/members/:roll/renew | `{plan, paidOn}` |
| POST | /api/classes | `{name, phone, email, date, time, goal}` |
| POST | /api/plans | Generate/save diet and workout plans, queue member email |
| POST | /api/reports/refresh | Explicitly regenerate all reports |
| POST | /api/reminders/run | Queue due reminders with daily deduplication |
| GET | /api/jobs | Recent notification statuses; no message bodies returned |

AI is used for attendance analysis, financial narrative, owner/caretaker tasks, demand forecasts, diet plans and workouts. Financial totals are calculated in code. Reports state missing evidence rather than inventing historical numbers. Member contact details are omitted from attendance data sent to Gemini; personal plan profiles contain fitness inputs and notes.

## Delivery and persistence

SQLite in `data/runtime.sqlite` stores notification status and dashboard cache only. Google Sheets holds business records. Preserve the entire data directory across deployments to retain reminder deduplication. Successfully queued emails and WhatsApp sends are processed independently of the original API response.

Failed provider calls are marked `failed`, and interrupted sends are marked `uncertain` after restart. They are not automatically retried because a timeout may occur after delivery. Review provider delivery logs before manually resending. WhatsApp `sent` means accepted by Meta, not confirmed delivery; delivery webhooks are not implemented.

Run exactly one backend instance. Member roll allocation is serialized inside that process; Sheets does not provide database transactions. Avoid simultaneous manual structural edits to sheets. A crash between a Sheets write and local notification enqueue can save the business record without its notification. Financial and booking writes do not yet have request idempotency: check the sheet after an ambiguous connection failure before submitting again. Plans run synchronously and may take a few minutes with Gemini; adjust reverse proxy timeouts accordingly.

## Deployment

Use one always-on Node host or a single Docker container, with a persistent `/app/data` volume, read-only service-account credential mount, and environment variables from the hosting secret store. Place it behind an HTTPS reverse proxy; Basic authentication must only travel over HTTPS in deployment. Set `HOST=0.0.0.0`, `APP_ORIGIN=https://your-domain`, and `PORT` as required by the host. Do not use ephemeral serverless hosting for the scheduler/SQLite queue. Keep the upstream port private to the reverse proxy.

Docker example (supply environment and mounts through your host's deployment settings): build this folder with its Dockerfile and expose port 3000 internally. The image excludes `.env`, credentials, source workflow exports and member spreadsheets.

Nothing is deployed, no live Sheets have been changed, and no real messages have been sent during development. Live integration verification requires credentials.

## Provider references

- [Google service-account authorization](https://developers.google.com/identity/protocols/oauth2/service-account)
- [Sheets values append](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append)
- [Gmail message sending](https://developers.google.com/workspace/gmail/api/guides/sending)
- [Gemini content generation](https://ai.google.dev/api/generate-content)
- [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/)

## Supabase member portal

The public /members page can use Supabase Auth and Postgres independently of the existing staff tools and Google Sheets. Both settings empty means browser-local demo mode. Demo data is never imported into live accounts. Demo numbers are local identifiers. Production portal numbers (KF-10001 and up) are distinct from staff roll numbers and do not verify paid membership.

1. Apply supabase/migrations/202612180001_member_portal.sql once in the project's SQL editor or through Supabase migrations. This creates the private member records with row-level security.
2. Enable email authentication and allow the exact application callback URL ending in /members in Authentication URL Configuration. For the local preview use http://127.0.0.1:3101/members. Use an HTTPS origin for production. Enable Confirm email. Keep the confirmation and recovery templates linked to {{ .ConfirmationURL }}.
3. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the server environment. Use only the public sb_publishable_ key. The member configuration endpoint returns these values to browsers. Never use an admin key. Restart the server with the configured environment.
4. Open /members, create an account, verify the email, sign in with the password and complete onboarding. Verify account isolation with two email addresses. If two devices edit concurrently, reload before retrying a conflicting save.

Each member owns one row with their verified email, full name, member number and personal portal data. Personal check-ins and meal or exercise logs are self-reported. Staff attendance and payments stay separate. Expert plans remain locked.

The browser module public/supabase-client.js is a locally bundled ESM build of createClient from @supabase/supabase-js. See public/supabase-license.txt.

## Staff access to member profiles

Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for email sign-in. Allow the exact /members callback for each deployed origin in Supabase Authentication. Set SUPABASE_SECRET_KEY only in server secrets. This privileged key bypasses row security. The staff dashboard requires ADMIN_PASSWORD and HTTPS in production. Everyone with the staff login can read the directory. The member portal uses the public key with per-user policies. Browser-only demo profiles never sync.

The directory reads club_members independently of the Sheets operations dashboard. Select Refresh to see recent changes. Expert plans are disabled pending Gemini configuration.

### Password accounts and welcome mail

Use /members for portal accounts. The Sheets reception form at /signup remains separate. In Supabase Authentication, enable password signups and email confirmation, require 8 or more characters with lowercase, uppercase, digits and symbols, and configure custom SMTP with the verified club sender. Test signup and recovery with a non-staff email. Existing email-link members can choose Forgot password to set their first password.

Apply 202612180003_member_session_limit.sql after the member table migration. It restricts table access to the current user's original Supabase session for 30 days. The browser also checks age on load, focus and before writes. Clearing browser storage, explicit logout and revoked sessions can require earlier login.

Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GMAIL_REFRESH_TOKEN on the server for the official Gmail user with gmail.send access. At verification or authenticated portal entry the server checks the bearer token, reads the assigned number under member row security and queues a welcome email once per user in the persistent SQLite job store. Use a single persistent worker and keep the data volume between deployments. Without OAuth settings no welcome message is queued. A later sign-in retries setup. Review failed or uncertain jobs before resending. Passwords never go to the welcome endpoint.
