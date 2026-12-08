# Software Requirements Specification

## Barber Queue Management System

| Document field | Value |
|---|---|
| Version | 1.0 |
| Status | Describes the current repository implementation |
| System type | Web application with REST API |

This specification records the capabilities and constraints evidenced by the current source code. It is not a claim that every visible dashboard panel is backed by a dedicated server API. The root [README](../README.md) contains developer setup instructions.

## 1. Introduction

### 1.1 Purpose

This document defines the functional and quality requirements for the Barber Queue Management System (BQMS). It is intended for developers, testers, shop operators, administrators, and project stakeholders.

### 1.2 Scope

BQMS provides web-based shop discovery, service booking, UPI payment submission, barber queue management, shop administration, and customer support workflows. It comprises a React browser application, an Express API, a MySQL database, and optional external services for email, image storage, and background jobs.

The system supports customers, shop owners, shop accounts, co-owners, and administrators. It is designed to reduce physical waiting and let customers see booking and queue progress.

### 1.3 Definitions

| Term | Definition |
|---|---|
| Shop | A barber business listed and managed through BQMS. |
| Queue ticket / booking | A service booking associated with a shop, barber, customer, selected services, payment details, and queue state. |
| Beneficiary | The person receiving the service; a customer may book for themself or another person. |
| Prebooking | A booking for a future date or scheduled time. |
| Co-owner | A shop-scoped staff account with explicit permissions. |
| UPI | Unified Payments Interface; in this implementation payment is made outside BQMS using a shop-provided QR. |
| Quote | A time-limited server-generated calculation of the booking selection, price, discounts, beneficiary, and shop QR reference. |

## 2. Overall description

### 2.1 Product perspective

The browser client communicates with the REST API under `/api`. The API authenticates requests, applies role and shop-scope authorization, validates user input, and reads or updates MySQL. The client uses periodic refresh for queue and booking updates; no WebSocket interface is implemented.

Core data is persisted in MySQL. The client also maintains local cached UI state. Media uploads are handled by the backend and stored in Cloudinary. Email is sent through configured SMTP. BullMQ and Redis support retryable emergency-closure notifications.

### 2.2 User classes

| User class | Capabilities |
|---|---|
| Customer | Register/sign in, discover approved shops, create and review own bookings, follow queue status, request service changes, submit reviews and complaints, and view notifications. |
| Owner | Create and manage owned shops, staff, services, hours, offers, queue, UPI QR, customer communication, and operational workflows. |
| Shop account | Sign in with shop credentials and manage the associated shop's operational pages, subject to the backend's shop-status checks. |
| Co-owner | Sign in to one associated shop and use only operations allowed by the assigned permission set. |
| Administrator | Sign in as an administrator, review shop status, list users/shops, and manage complaints routed to the administrator. |

### 2.3 Operating environment and dependencies

- Modern browser capable of running the React application.
- Node.js 20.19+ or 22.12+ for the installed Vite 8 toolchain; backend package declares Node.js 20+.
- MySQL 8.0.16+ using InnoDB and `utf8mb4`.
- Redis for background emergency-closure email delivery.
- SMTP credentials for OTP and outbound email.
- Cloudinary credentials for image upload.
- Production deployment must set explicit CORS origins and a secure `JWT_SECRET`.

### 2.4 External interfaces

| Interface | Purpose |
|---|---|
| HTTP/JSON REST API | Browser-to-server communication. |
| MySQL | Persistent application records and transactions. |
| SMTP | OTP, booking/contact, and closure email delivery. |
| Cloudinary API | Image storage for shop assets and UPI QR images. |
| Redis/BullMQ | Asynchronous, retryable closure-notification processing. |
| UPI application | External payment execution and verification by the customer/shop; not integrated through an API. |

## 3. Functional requirements

### FR-01: Authentication and account access

1. The system shall allow customer and owner account registration and sign-in using an email OTP and/or password, subject to server-side account rules.
2. The system shall provide password login, OTP verification, and password reset flows.
3. The system shall provide separate shop login for shop credentials and support co-owner credentials.
4. The system shall issue an access token after successful authentication and require a valid token for protected API operations.
5. The system shall reject inactive, blocked, unapproved, or otherwise unauthorized account access as applicable to the account type.
6. The system shall restrict administrator access to the configured administrator identity.

### FR-02: Shop discovery

1. The system shall expose public shop listings and shop details needed for customers to inspect services, barbers, location, hours, photos, policies, and available offers.
2. The system shall only expose shops that are approved and active for customer booking.
3. The system shall expose service date-unavailability information to prevent booking unavailable services.

### FR-03: Shop administration

1. An owner shall be able to create and manage owned shop profiles, location, photos, policies, hours, and active/open status.
2. A newly created shop shall require administrator approval before appearing as bookable.
3. An administrator shall be able to change shop status; supported statuses include pending, approved, rejected, and suspended.
4. An owner shall be able to resubmit a rejected shop where supported by the application.
5. Shop records and their associated operational data shall be scoped to the owning or authorized shop account.

### FR-04: Staff, services, and permissions

1. Authorized shop users shall be able to create and update barbers and services, including service price/duration, barber availability, and barber-service relationships.
2. Authorized shop users shall be able to configure dated service unavailability.
3. An owner shall be able to create, update, and deactivate co-owner accounts and assign permissions.
4. The API shall enforce co-owner permission keys and shop scope; client-side visibility alone shall not grant access.

### FR-05: Hours, schedules, and closures

1. Shop users shall be able to configure weekly availability and dated exceptions using the available shop settings.
2. Authorized shop users shall be able to set, update, end, or inspect emergency closures by time period or date period.
3. The system shall prevent new bookings that conflict with applicable shop closure or availability rules.
4. When a closure affects existing bookings, the system shall record affected-booking notification work and attempt customer email delivery through the background job mechanism.
5. The system shall support customer closure choices exposed by the queue workflow, including waiting or requesting a refund decision. Refund execution is not provided by an external payment gateway.

### FR-06: Quotes and booking/payment submission

1. A customer shall be able to select one or more services, quantities, a barber, a booking date/time, and a beneficiary.
2. The system shall calculate the service amount and duration from server-side records and evaluate applicable offers.
3. The system shall reject invalid selections, unavailable services, ineligible offer use, unavailable time slots, and full barber queues.
4. The system shall issue a time-limited quote that binds the customer, selection, beneficiary, amount, and shop payment QR context.
5. The customer shall be able to submit a booking after paying the quoted amount using the displayed shop UPI QR.
6. On submission, the server shall revalidate the booking selection and quote before creating a pending payment-submitted booking.
7. The system shall allow an authorized shop operator to accept or decline a pending booking. Only acceptance places the booking into the active queue.
8. The system shall retain payment references and status as booking records; it shall not initiate or verify payment through a payment-provider integration.

### FR-07: Queue and scheduled bookings

1. The system shall maintain queue state per shop and barber.
2. A shop operator shall be able to advance or resolve queue tickets using the supported lifecycle states: Waiting, Your Turn, In Service, Completed, Skipped, No Show, Cancelled, Scheduled, Prebooked, and Emergency Closed.
3. The API shall enforce valid state transitions and record booking/queue status changes in the audit log.
4. The system shall enforce configured barber queue capacity when accepting applicable bookings.
5. The system shall support same-day scheduled bookings and future prebookings, and promote eligible scheduled bookings into the live queue as capacity and timing permit.
6. The customer shall be able to view their booking and queue status and an estimated wait based on queue/service duration data.
7. Queue data shall refresh periodically in the browser; it is not guaranteed to be instantaneous.

### FR-08: Booking changes

1. A customer shall be able to request a service change to an eligible booking.
2. The system shall record proposed services, revised price/duration, and any payment or refund review required for the change.
3. An authorized shop operator shall be able to approve or reject a service-change request and record the applicable confirmation.

### FR-09: Offers and discounts

1. An authorized owner shall be able to create and update shop promotional schemes.
2. The system shall support percentage or fixed discounts, promo codes, minimum amounts, optional usage limits, service/barber scope, and active periods.
3. The system shall support BOGO-style offers and happy-hour rules represented by the offer model.
4. The booking quote shall determine eligibility and apply discounts/reward services; the client shall not be authoritative for the final amount.

### FR-10: Reviews

1. A customer shall be able to submit a review for a completed service associated with that customer and shop.
2. The system shall reject reviews for visits that are not completed and shall prevent more than one review for the same queue ticket.
3. Shop rating and review information shall be available to the relevant shop/customer views where exposed by the application.

### FR-11: Complaints

1. A customer shall be able to submit a complaint against a shop owner or a staff member and view their own complaints.
2. The system shall validate that a staff member named in a complaint belongs to the selected shop.
3. Shop owners/staff shall be able to view and update eligible staff-targeted complaints.
4. Administrators shall be able to view and update owner-targeted complaints.
5. The system shall support Open, In Progress, Resolved, and Closed complaint states and notify the customer when a complaint is resolved.

### FR-12: Notifications and communication

1. The system shall provide a notification listing for supported users.
2. Authorized shop users shall be able to send booking-related email messages to customers.
3. The system shall send OTP and booking/closure-related emails when SMTP is configured and the relevant workflow is used.
4. The system shall make notification delivery failures explicit in operational logs or workflow responses where implemented; it shall not treat a failed external delivery as successful delivery.

### FR-13: Administration

1. An administrator shall be able to list shops and user accounts and change shop approval status.
2. An administrator shall be able to inspect and resolve complaints assigned to the administrator workflow.
3. The web client contains additional administrative pages. Their presence does not imply a dedicated backend API for every page or operation.

## 4. Business rules and state

| ID | Rule |
|---|---|
| BR-01 | Customer-facing shop results and booking require an approved, active shop. |
| BR-02 | The server is authoritative for prices, durations, offer calculations, availability, capacity and booking state. |
| BR-03 | A booking with payment status `payment_submitted` remains pending until shop action; it is not an active queue ticket until accepted. |
| BR-04 | Queue state changes must follow the transition rules defined by the backend. |
| BR-05 | A review is allowed only after the associated visit is completed, and each queue ticket can be reviewed once. |
| BR-06 | Co-owner permissions are evaluated against the requested shop/resource as well as the assigned permission. |
| BR-07 | The shop's uploaded UPI QR is used to direct payment outside BQMS; the shop checks the transaction independently. |
| BR-08 | Booking prices are denominated in INR. Database sessions use UTC; booking date selection in the browser uses India local time. |

The active booking record is `payment_bookings`. The schema also retains legacy `queue_entries`, `payments`, `refunds`, and `reviews` tables for compatibility; new work should use the current booking and review records.

## 5. Data requirements

The primary relational entities are:

- **Identity:** `users`, `otp_codes`.
- **Shop configuration:** `shops`, `shop_photos`, `services`, `barbers`, `barber_services`, `shop_co_owners`, `service_unavailability`.
- **Offers:** `schemes`.
- **Booking and queue:** `payment_bookings`, `booking_service_edits`.
- **Customer feedback/support:** `booking_reviews`, `complaints`, `notifications`.
- **Operations and traceability:** `emergency_closures`, `emergency_closure_notifications`, `audit_logs`, `schema_migrations`.

The consolidated schema is [`database/schema.sql`](../database/schema.sql). It requires MySQL 8.0.16 or later and includes guarded, repeatable upgrade statements.

## 6. Non-functional requirements

### 6.1 Security

1. The API shall authenticate protected requests using a signed JWT and verify current account/shop status.
2. Passwords and OTP values shall be stored as hashes rather than plaintext.
3. Authentication, role, and shop-scope authorization shall be enforced on the server.
4. The API shall validate request data and apply rate limits to general API, login, and OTP requests.
5. Production deployment shall use a strong private JWT secret, explicit CORS origins, and TLS at the deployment boundary.
6. Credentials and secrets shall be supplied through environment configuration and shall not be committed to source control.

### 6.2 Reliability and data integrity

1. Booking quote/submit operations shall re-check critical business rules on the server to avoid trusting stale or modified browser data.
2. Changes to booking/queue state shall use transaction-aware operations where required and reject invalid transitions.
3. Queue capacity and scheduling checks shall account for applicable pending/committed bookings.
4. Closure email jobs shall support retries and a persistent delivery record for reconciliation.
5. Database outages and external service configuration failures shall be surfaced rather than represented as successful operations.

### 6.3 Performance and freshness

1. The customer-facing shop listing supports conditional HTTP caching where applicable.
2. Queue/booking screens periodically refresh relevant operational state; the current client uses an approximately eight-second refresh loop for its primary booking synchronization.
3. No formal throughput, latency, availability, or concurrent-user service-level objective is specified in this repository.

### 6.4 Usability and compatibility

1. The user interface shall provide role-specific pages and navigation for supported account types.
2. The browser application shall communicate with the configured API origin and handle expired sessions by clearing the session and returning the user to the relevant sign-in flow.
3. No native mobile application or formal accessibility conformance level is specified.

## 7. Constraints, assumptions, and limitations

- A MySQL schema must be imported before the API can serve normal application operations. The migration runner supports numbered files, but no `database/migrations/` files are included in this checkout.
- OTP and outbound email delivery require working SMTP settings. Development OTP is restricted to development mode and is not suitable for production.
- Cloudinary is required for image uploads, but not for running non-upload workflows.
- Redis is used by BullMQ for emergency-closure notification jobs.
- UPI payments occur outside the application. No payment gateway, automatic settlement verification, or automatic refund transfer is implemented.
- Customer queue updates are refreshed periodically rather than pushed over a real-time transport.
- The web client stores authentication in `sessionStorage` and caches some interface/application state in `localStorage`; server records remain authoritative for secured booking and shop operations.
- Administrative UI pages are broader than the API surface. Do not treat every visible metric or panel as a server-backed administrative capability without verifying its data source.
- The repository does not define formal production hosting, backup/retention policy, support SLA, load target, or licensing terms.

## 8. Verification and acceptance checks

The system is acceptable for local development when the following checks pass:

1. With MySQL configured and `database/schema.sql` imported, the backend starts and `/api/health` reports a healthy database connection.
2. Customer and owner authentication succeed only with a valid password or email OTP flow; protected APIs reject missing/invalid tokens.
3. Public shop listing excludes shops that are not approved and active.
4. Booking quote and submit reject invalid services, dates, barber/shop mismatches, expired/changed quote data, and unavailable queue capacity.
5. A submitted payment is visible to an authorized shop operator as pending; acceptance creates/activates the queue ticket, while decline does not.
6. Queue operations reject invalid state transitions and expose updates to the customer after the client's refresh.
7. A review cannot be submitted until its booking is completed and cannot be duplicated for the same ticket.
8. Complaints remain scoped to the customer/shop/target workflow and support status updates by the appropriate operator.
9. With SMTP, Cloudinary, and Redis configured, the corresponding email, upload, and background closure-notification integrations operate; without their configuration, those integrations are not considered available.
10. Backend tests pass with `npm test`; frontend lint/build and backend syntax check pass using the scripts documented in the root README.
