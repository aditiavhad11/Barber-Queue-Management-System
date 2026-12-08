# Barber Queue Management System

<<<<<<< HEAD
Theeeek Hai

---

## What changed in this version

- **No more data loss on refresh.** The browser no longer stores queue, payment, notification or complaint data; everything is read from MySQL.
- **Position changes** are made by the server and only allowed when the customer's status is "Your Turn". Errors are shown to the customer.
- **Async email without Redis.** OTP emails are sent in the background; closure and admin emails go through the `mail_outbox` table and a background worker (retries up to 5 times). Redis/BullMQ were removed.
- **Closures:** emergency closures, annual-schedule closed dates and admin suspensions put affected bookings on hold and email the customers. Each customer chooses *wait* or *refund*; a refund asks for a phone number (prefilled from the profile) which the owner and admin see.
- **Profile:** name, phone and the 5 most recent bookings, payments, complaints and reviews.
- **Admin:** Messages (in-app and/or email to one person or a group), complaint -> AI-drafted owner email (reviewed before sending), suspend a shop for 5 days, 10 days or permanently (temporary ones lift themselves; permanent only by an admin), real Payments / Refunds / Reviews / Customers / Security pages.
- **Database:** `database/schema.sql` is applied automatically on backend start (safe to re-run).

### New settings (backend/.env)
`GROQ_API_KEY` (optional, https://console.groq.com) and `GROQ_MODEL`. Without a key the admin gets a plain template instead of an AI draft. Only the complaint text, shop name and owner name are sent to Groq.
=======
A web application for discovering barbershops, submitting service bookings and UPI payments, and managing per-barber customer queues. Shop owners and authorized shop staff maintain shop operations; administrators review shops and resolve complaints.

See the [Software Requirements Specification](docs/SRS.md) for the roles, workflows, requirements, data model, and current system boundaries.

## Features

- **Customers:** browse approved shops, view services/barbers and offers, book for themselves or another person, submit a UPI payment, track queue status and estimated wait, request service changes, review completed visits, and submit complaints.
- **Owners:** create and manage shops, configure services/barbers/hours/policies, manage bookings and queues, set UPI QR details, manage offers, and handle operational closure and complaint workflows.
- **Shop staff and co-owners:** access shop operations using shop or co-owner credentials. Co-owner actions are restricted by shop scope and assigned permissions.
- **Administrators:** manage shop approval status, inspect platform shop/user information, and handle complaints routed to the administrator.
- **Operations:** scheduled bookings, barber queue-capacity checks, emergency closures, customer notifications, email, and image uploads.

## Important workflow details

1. A customer selects a shop, services, barber, date/time, and beneficiary. The server calculates the quote and validates shop/service availability, offer eligibility, and queue capacity.
2. The customer pays using the shop's uploaded UPI QR and submits the payment details through the application.
3. The shop checks the payment in its own UPI app and accepts or declines the booking. **Only an accepted booking is placed into the queue.**
4. The customer and shop can follow the ticket's queue status. The shop advances or resolves tickets as service proceeds.

The application does **not** integrate a payment gateway or automatically verify UPI transactions. Payment acceptance and refund decisions require shop-side action. Queue views refresh periodically; they do not use a WebSocket connection.

## Technology

| Area | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 3, Axios |
| Backend | Node.js (ES modules), Express 5, JWT, bcryptjs, Zod |
| Database | MySQL 8.0.16 or later |
| Email | SMTP via Nodemailer |
| Image storage | Cloudinary |
| Background work | BullMQ and Redis (emergency-closure notification jobs) |

## Repository layout

```text
backend/
  src/
    config/         Database, mail, auth/security and migration configuration
    controllers/    Request handlers for each business area
    jobs/           Emergency-closure notification worker
    middleware/     Authentication, permissions, validation and rate limits
    models/         Authentication data access
    routes/         HTTP API routes
    services/       Booking state, queue capacity, scheduled queue, offers
    test/           Node.js test suite
  .env.example
database/
  schema.sql        Consolidated MySQL schema and guarded upgrade statements
docs/
  SRS.md            Software Requirements Specification
frontend/
  src/
    components/     Shared and shop-operation components
    hooks/          Authentication and application state
    layouts/        Public, customer, owner, shop and admin layouts
    pages/          Screens grouped by role
    services/       API client and image upload client
  .env.example
```

## Prerequisites

- Node.js **20.19+** or **22.12+** and npm.
- MySQL **8.0.16+**.
- Redis for the BullMQ-backed emergency-closure notification feature.
- SMTP credentials for OTP and email notifications.
- Cloudinary credentials if image upload is required.

## Local setup

1. **Initialize the database.** Run [`database/schema.sql`](database/schema.sql) in MySQL Workbench or with the MySQL command-line client. It creates the `barber_queue` database and is designed to be safe to run again.

   The backend startup checks for SQL files under `database/migrations/`, but this checkout does not include that directory or numbered migration files. Import `database/schema.sql` before starting the API; the migration command is not a substitute for this initial import.

2. **Create backend configuration.** Copy `backend/.env.example` to `backend/.env`, then set the required local values. At minimum configure:
   - `JWT_SECRET` with a long, random secret.
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`.
   - `CLIENT_URL` to the frontend origin, normally `http://localhost:5173`.
   - SMTP settings (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_APP_PASSWORD`, and optionally `EMAIL_FROM`) for email OTP.
   - `ADMIN_EMAIL` for the administrator account.
   - `REDIS_URL` for background emergency-closure emails.
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for uploads.

   Keep `.env` files private and out of version control. The repository ignores `.env` files; use the example files as templates, not as production credentials.

3. **Create frontend configuration.** Copy `frontend/.env.example` to `frontend/.env`. The default `VITE_API_URL=/api` works with the included Vite proxy when the backend runs on port 4000.

4. **Install dependencies and run the backend** in one terminal:

   ```powershell
   Set-Location backend
   npm install
   npm run dev
   ```

   The API listens on `http://localhost:4000`; check `http://localhost:4000/api/health`.

5. **Install dependencies and run the frontend** in another terminal:

   ```powershell
   Set-Location frontend
   npm install
   npm run dev
   ```

   Open the Vite URL, normally `http://localhost:5173`.

On Windows, [`START.bat`](START.bat) opens separate backend and frontend development windows and runs `npm install` in both directories before starting Vite and the API.

## Environment configuration

| File | Key settings |
|---|---|
| `backend/.env` | `PORT`, `CLIENT_URL`, `JWT_SECRET`, `DB_*`, `ADMIN_EMAIL`, `OTP_TTL_MINUTES`, `EMAIL_*`, `CLOUDINARY_*`, `REDIS_URL` |
| `frontend/.env` | `VITE_API_URL` |

`ALLOW_DEV_OTP=true` is restricted to `NODE_ENV=development`; do not enable it in production. The API requires `JWT_SECRET` at startup. Production CORS configuration requires explicit allowed origins in `CLIENT_URL`.

## API areas

All API routes are under `/api`.

| Prefix | Purpose |
|---|---|
| `/auth` | OTP, password, shop login, password reset and administrator user listing |
| `/shops` | Public shop listing; shop, barber, service, co-owner and closure management |
| `/bookings` | Quotes, payment submissions, booking decisions, queues, UPI settings and service edits |
| `/schemes` | Shop offers, including discounts, BOGO and happy-hour rules |
| `/reviews` | Review submission for completed visits |
| `/complaints` | Customer complaint creation and owner/admin resolution |
| `/notifications` | Booking/contact email workflows and notification listing |
| `/uploads` | Validated image uploads |
| `/admin` | Administrator shop listing |
| `/health` | Database health check |

Role and shop-scope checks are applied by the API in addition to frontend route guards. The backend is the source of truth for booking quotes, payment submissions, shop approval status, and queue state.

## Development checks

Run commands from the corresponding directory:

```powershell
# Backend
npm test
npm run build

# Frontend
npm run lint
npm run build
```

`npm run build` in the backend performs a Node.js syntax check of the server entry point.

## Data and implementation notes

- MySQL stores accounts, shops, barbers, services, offers, bookings, queue states, complaints, reviews, notifications, and audit records. `payment_bookings` is the active combined booking/payment/queue record; legacy `queue_entries`, `payments`, `refunds`, and `reviews` tables remain for compatibility.
- Passwords and OTP codes are stored as hashes. API access tokens are short-lived JWTs. The browser keeps the authentication token in `sessionStorage`; some UI state and the last-known wait display are cached in `localStorage`.
- Shop photos, barber photos, and payment QR images are uploaded to Cloudinary through the backend.
- SMTP is needed to deliver OTP and customer email. Redis/BullMQ handles retryable emergency-closure email jobs; the scheduled queue worker runs in the backend process.
- The database uses UTC sessions; booking UI date selection is based on India local time. Prices are displayed in Indian rupees (INR).

## License

No license file is currently included in this repository. Confirm project licensing before redistribution.
>>>>>>> bfa3afb5cf434bbb3778ef1b8a5b45bf209928e5
