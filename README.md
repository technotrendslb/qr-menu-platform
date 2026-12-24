# QR Menu Platform

One project, one dependency installation, one shared restaurant application, and a separate MySQL database for every restaurant.

```text
qr-menu-platform/
├── super-admin/              # Platform website and manager React app
├── restaurant-frontend/      # Shared restaurant website, menu and admin React app
├── backend/                 # Node API/gateway and shared PHP menu service
│   └── php/
├── database/
│   ├── master-schema.sql
│   ├── restaurant-schema.sql
│   ├── migrations/restaurant/
│   └── backups/              # Private pre-migration SQLite snapshot
├── restaurants/
│   └── menu-qr/uploads/      # Existing restaurant; new restaurants use their slug
├── scripts/                 # Tenant migration runner
├── tests/                   # Platform integration checks
├── package.json
└── .env                     # Private server configuration
```

The root `node_modules` directory supplies both frontends and the Node backend. Each frontend has its own generated `dist` folder. There are no separate frontend package installations or external project-path dependencies.

## Run

Requirements: Node.js 20+, MySQL 8.0.13+ or MariaDB 10.4+, and PHP 8.1+ with PDO MySQL, mbstring and fileinfo. Start MySQL in XAMPP first.

Run these commands from this folder:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd start
```

- Platform website: http://localhost:3000/
- Super Admin: http://localhost:3000/admin
- Existing restaurant: http://localhost:3000/r/menu-qr/
- Restaurant admin: http://localhost:3000/r/menu-qr/#/admin

The manager password remains in `.env`. The imported restaurant's login details remain in the private `migration-access.json` file. Neither file is served publicly. `npm.cmd run dev` starts manager development mode; rebuild the restaurant frontend with `npm.cmd run build:menu` after restaurant UI changes.

## Restaurants and data

### Menu plans and item presentation

Super Admin > Pricing manages the three annual menu subscriptions: **Simple** (text-first browsing), **Deluxe** (photo menu with chef selections and offers), and **Ordering** (table, in-app and WhatsApp orders). Initial annual prices are $39, $59 and $60. These are editable platform prices, not fixed limits. Choosing a plan when adding or editing a restaurant fills its annual price; an agreed custom price can be entered. Existing restaurants retain Ordering and their saved annual prices. Updating platform prices affects new subscriptions; it does not rewrite existing agreements.

Simple and Deluxe display browse-only menus and reject order creation at the API, including AI order confirmation. The subscription plan is controlled by Super Admin, independently of restaurant settings. Changing a restaurant's plan preserves its catalog and historical orders.

Restaurant Admin > Item labels & icons contains reusable labels such as Seasonal, Chef selection, Spicy and Vegetarian. Create or edit a label, then select it in Add item / Edit item. Labels and their icons appear on the public menu. Size rows have selectable icons and individual prices; price units accept piece, cup, kg, plate and other short units. Public prices display, for example, `$12.00 / piece`. Deluxe features dishes carrying a chef or star icon in its selection carousel. Brand colors follow the restaurant's theme settings.

Run `npm.cmd run migrate:tenants` after updating an existing installation to add the item-label tables and size-icon column. Platform startup creates the plan-pricing table and adds the customer plan field when needed.

Adding a customer provisions a restaurant database, a restricted MySQL account, administrator credentials, defaults and `restaurants/<slug>/uploads/`. Menu and admin URLs are generated automatically. Table QR codes are managed from the restaurant admin. Subscription expiry and archiving block menu/API access; restoring an archive retains subscription checks.

The central database remains `qr_menu_master`. Existing restaurant MySQL databases and their contents are unchanged by the folder consolidation. The migrated SQLite database is retained once at `database/backups/pre-mysql.sqlite` for recovery; it has no runtime role. Duplicate SQLite copies, the old template, one-time import scripts, duplicate dependencies, temporary repair scripts and separate project folders have been removed.

Orders are saved in the restaurant's own database. WhatsApp ordering saves the order first, then opens a prepared message; the customer reviews it and taps **Send** in WhatsApp. A direct WhatsApp link remains on the confirmation screen if popups are blocked.

### Per-restaurant AI waiter

The optional AI waiter runs from each restaurant's own menu and database. Obtain a Gemini API key, then put `GEMINI_API_KEY=your-key` in the root `.env` file (copy `.env.example` if needed). The default model is `gemini-3.5-flash-lite`, a low-latency model with function-calling support; optionally set `GEMINI_MODEL` to another supported model. Keep the key server-side; never add it to frontend code or commit it. The bundled PHP service inherits the Node platform's environment, so restart the platform after changing `.env`. If PHP is deployed separately with `PHP_API_PORT`, set the same variables in the PHP service's environment and restart that service too. Run `npm.cmd run migrate:tenants`, then open Restaurant Admin > QR & settings > AI Waiter settings for each restaurant, check Enable AI waiter, and save. Each tenant can independently enable the assistant, chat-based order preparation and offer recommendations. It is hidden on public menus when disabled or when the provider key is not configured.

AI-prepared orders require the customer to confirm in the widget and are saved through the normal restaurant order and audit tables. Item availability and prices are checked again at confirmation. Conversation text and relevant restaurant menu data are sent to the configured Gemini API; do not enter sensitive personal information in chat. The waiter is instructed not to guess menu or allergen facts, but restaurant staff should verify dietary and allergy information.

## Schema changes and checks

```powershell
npm.cmd run migrate:tenants
npm.cmd run test:platform
npm.cmd run test:restaurant
```

Add new SQL files in `database/migrations/restaurant/` rather than editing previously applied files. The runner records checksums and uses a per-database lock. Back up before deploying migrations: MySQL DDL is not transactional, so migrations must tolerate partial failures.

The platform integration test creates and cleans up its own uniquely named test master database, restaurant databases, accounts and asset directories. It checks provisioning, shared static serving, orders, receipts, uploads, restricted database grants, tenant isolation, contact configuration, renewals, expiry, archiving and restoration. Restaurant checks cover sessions, themes, table rendering, order confirmation and order validation.

## Hosting and backups

Copy `.env.example` to `.env` for a new installation and configure private MySQL credentials, manager password and signing secret. `TENANT_ASSET_ROOT` defaults to this project's `restaurants` directory. No absolute path to either old project is required. Set `PHP_BINARY` if PHP is not available on PATH, and set `PUBLIC_ORIGIN` to the reachable HTTPS platform address before generating live restaurant links or QR codes.

The automatically started PHP built-in server is for local use. For production, run Apache/nginx with a PHP service on a loopback HTTP port, routing `/api/*` and `/uploads/*` through `backend/php/public/index.php`. Configure `PHP_API_PORT` and a random 32+ character `PHP_GATEWAY_SECRET` on Node. Configure PHP with the same `MYSQL_*` values and absolute `TENANT_ASSET_ROOT`, and set its `PLATFORM_GATEWAY_SECRET` to that same gateway secret. Direct requests without the secret must return 403; the gateway checks this at startup. Expose only the platform gateway publicly.

Back up `qr_menu_master`, each restaurant MySQL database and its `restaurants/<slug>/uploads/` folder together. The master registry stores private connection and signing credentials. Keep backups private and configure TLS and process supervision on your host. Scheduled backups are not configured.

## Central Gmail email service

The Node gateway sends through the Gmail REST API using OAuth 2.0. SMTP is not used. Super Admin > Settings > Configuration contains delivery settings, the administration email, mobile number and WhatsApp number used on the public contact page. Restaurant branding, test delivery and searchable email logs are available in their own settings tabs. The Dashboard also shows collected revenue, expenses, subscriptions and recent contact requests. Form action buttons have spacing from their inputs.

### Google configuration

1. Enable Gmail API in your Google Cloud project. Configure the OAuth consent screen and create an OAuth client of type **Web application**.
2. Set `PUBLIC_ORIGIN` to your platform's HTTPS origin (localhost HTTP is supported for development). Register the exact redirect URI displayed in Email Configuration: `<PUBLIC_ORIGIN>/api/email/oauth/callback`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the private server `.env` or deployment secret store. Never use a `VITE_` prefix for these values. Set `EMAIL_ENCRYPTION_KEY` to 32 random bytes encoded as 64 hexadecimal characters. This installation has a generated encryption key already; keep it stable and back it up privately. A new deployment can generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. Run `npm.cmd run migrate:tenants` and restart the Node service after changing its environment. This migration adds an email outbox to active and archived restaurant databases. Newly provisioned restaurants receive it automatically.
5. Open Super Admin > Settings, enter the authorized mailbox as Sender email, save delivery settings, and choose **Connect Google**. Authorize the intended central Gmail account. Enable delivery, save, and send a test email. Delivery is asynchronous; check Email logs for its final result.

Only `https://www.googleapis.com/auth/gmail.send` is requested, with offline access. No inbox, profile or contacts scopes are requested. Google OAuth refresh tokens and cached access tokens are AES-256-GCM encrypted in the master database using the separate server encryption key. OAuth uses expiring, single-use server state, a browser-bound HttpOnly cookie and PKCE. Secrets and tokens are not returned by configuration or log endpoints. The Google client ID appears in Google's authorization URL as required by OAuth; the client secret and refresh token stay on the server.

Access tokens renew automatically before use when expired, with one forced refresh on a Gmail 401 response. OAuth grants issued while an external Google consent screen is in Testing can expire after seven days; prepare the consent screen and publishing status for the intended production use. The Google Cloud credentials and mailbox consent must be supplied by the platform owner; tests use mocked Google endpoints and never send real email.

Google references: [send endpoint](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send), [send-only scope](https://developers.google.com/workspace/gmail/api/auth/scopes), [offline OAuth and refresh tokens](https://developers.google.com/identity/protocols/oauth2/web-server), [Gmail error handling](https://developers.google.com/workspace/gmail/api/guides/handle-errors), [refresh-token expiration](https://developers.google.com/identity/protocols/oauth2/).

### Automatic messages and isolation

- Creating a restaurant queues registration and account activation emails for its saved contact email. Provisioning and email events commit together. Restoring an archived account queues an activation message. No plaintext passwords are emailed.
- Recording a renewal queues the new expiration date in the same transaction as the payment.
- The worker checks subscriptions hourly, queues one reminder within seven days before expiry, and one expiration notice after expiry. Keys include the restaurant and subscription end date to prevent repeat notices.
- Super Admin can reset each customer password from **Customers → More → Reset password**. Enter and confirm a new password of 10–200 characters. Only that customer’s password changes and their existing administrator sessions are invalidated. No recovery email or Gmail connection is required. Restaurant self-service and Super Admin account recovery are disabled. Use **Email login details** separately when you want to email the customer.
- Customers can optionally provide an email in checkout. The order and its receipt outbox entry commit together inside that restaurant's database, including additions to an open table order. No email address is required for ordering. The Node worker reads each outbox with that restaurant's restricted MySQL account, derives the tenant identity from the registry connection, and copies the event to the central queue using a unique tenant/outbox key. Dispatched outbox bodies are cleared. Restaurant tokens cannot access centralized settings or logs.
- Each restaurant can have a display name, Reply-To email, accent color and footer. Escaped, responsive HTML templates and plain-text alternatives cover all events. The authenticated central mailbox remains the actual sender; arbitrary unverified From addresses are not used.

### Queue operations

The background worker starts with `npm.cmd start`. Application requests write durable database events; Gmail HTTP calls happen in the worker. Default limits are six attempts per minute globally and 60 attempts per restaurant per hour; Super Admin can adjust them within bounded ranges. Database locks serialize sending across server instances. Queue timestamps use UTC independently of the database session's timezone.

Transient Google rate/server errors use exponential backoff with jitter and respect Retry-After, with at most five delivery attempts. Authentication failures pause delivery and show a persistent alert across Super Admin, polled every 15 seconds. An alert email is held for the Super Admin email address and delivered after reconnection, since a revoked mailbox cannot send the notification during an outage. Correct credentials, API access and reconnect Google to resume. Disconnect removes local tokens; remove the app from Google Account permissions to revoke its grant at Google too.

Network interruptions during Gmail submission and workers interrupted mid-delivery are marked **uncertain** and are not automatically retried, because delivery may already have occurred. Review the actual sender mailbox before arranging a manual replacement; email delivery is not exactly-once. Permanent failures are logged without retry. Unsent messages expire after 24 hours (reset messages after 30 minutes). Bodies are encrypted while queued, removed on successful delivery/expiry, and cleared from failed or uncertain jobs seven days after their expiry. Logs expose status, recipient, event, timestamps and sanitized errors, never message bodies, reset links or Google tokens. The settings view shows the latest 200 jobs; full records remain in the master database for operations.

Messages without a valid recipient are skipped. If the server encryption key is absent, email events are skipped with an operator log so existing account/payment operations still work. Configure the service fully before relying on delivery. Pending messages remain paused when delivery is disabled. Orders and WhatsApp handoffs continue independently of Gmail availability.

```powershell
npm.cmd run test:email
npm.cmd run test:admin
npm.cmd run test:restaurant
npm.cmd run test:platform
```

The Gmail test uses an isolated master database and temporary tenant databases. It covers send-only OAuth, PKCE/state/cookie checks, encryption, MIME/header and HTML safety, lifecycle events, transactional order receipts, tenant isolation, password recovery, refresh/revocation, retries, rate limits, concurrency and queue expiration without contacting Google.

## Cloudflare R2 restaurant image storage

Uploads use server storage until you enable R2. Existing local images continue to load after enabling it. New menu item images, offers, restaurant logos, cover photos and menu PDFs then go to R2. No R2 credentials are exposed to the browser.

1. Create an R2 bucket in Cloudflare. Create an S3 API access key with Object Read & Write permission restricted to that bucket.
2. Connect a public custom domain to the bucket, such as https://images.example.com. This domain serves public restaurant images; do not use a bucket containing private documents. See https://developers.cloudflare.com/r2/buckets/public-buckets/.
3. Set the following server environment values in .env (use .env.example as the template):

   ASSET_STORAGE=r2
   R2_ACCOUNT_ID=your-cloudflare-account-id
   R2_ACCESS_KEY_ID=your-r2-access-key-id
   R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
   R2_BUCKET=your-bucket-name
   R2_PUBLIC_URL=https://images.example.com
   R2_PREFIX=restaurants

4. Restart your existing Node service once. Creating a customer now creates folder markers in R2 under restaurants/<restaurant-slug>/, including menu/, offers/ and branding/. The slug comes from the restaurant name, with a unique suffix for duplicate names. It stays stable when a restaurant changes its display name. Existing customers get their cloud folders as they upload new files.

Menu images and PDF menus go in menu/, offer images in offers/, and logos and cover photos in branding/. Each upload uses a random filename. Replacement uploads use new URLs, allowing immutable caching; the previous unused object is removed. Database rows store compact r2/ references, and tenant upload URLs redirect to the public Cloudflare domain. A storage failure leaves the previous image reference intact; it does not silently save a new upload to local storage.

Existing server files are not automatically migrated or deleted. Keep their uploads folders in your backups. Back up the R2 bucket and restaurant databases together; keep the configured bucket, domain and prefix stable. After uploading cloud images, keep R2 configured so those images remain available.

The standard Node-managed PHP setup requires no extra service. It starts an authenticated, loopback-only storage bridge on a free port. For externally managed PHP (PHP_API_PORT), set STORAGE_BRIDGE_PORT to a reserved local port and set TENANT_STORAGE_URL=http://127.0.0.1:<that-port>, ASSET_STORAGE=r2 and the existing PLATFORM_GATEWAY_SECRET in the external PHP environment. The bridge secret must match PHP_GATEWAY_SECRET in Node. Never publish or proxy the storage bridge port. R2_ENDPOINT is optional for Cloudflare jurisdiction-specific endpoints.

Run npm run test:storage for SDK, bridge and full PHP upload integration tests against a local S3-compatible mock. The tests use fake cloud credentials and temporary MySQL databases and do not contact a real Cloudflare account. Run npm run test:platform to verify local storage compatibility.
