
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
