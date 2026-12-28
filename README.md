<div align="center">
  <img src="public/images/bujji-logo.jpg" alt="Bujji Cellulars logo" width="100">
  <h1>Bujji Cellulars</h1>
  <p>Shop for electronics, book a phone repair and follow your order from one account.</p>
  <p><a href="https://bujji-cellulars.netlify.app/">Visit the store</a> · <a href="https://bujji-cellulars.netlify.app/shop">Browse products</a> · <a href="https://bujji-cellulars.netlify.app/repairs">Book a repair</a></p>
</div>

Bujji Cellulars connects an online shop with a physical electronics store. Customers can buy phones, accessories, appliances and power equipment. Store staff use the same inventory for online orders and sales at the counter.

| I want to… | Start here |
| --- | --- |
| Buy something or check a payment | [Shopping and payments](#shopping-and-payments) |
| Book a repair or check its progress | [Phone repairs](#phone-repairs) |
| Manage stock, orders or staff | [Store operations](#store-operations) |
| Run the project on my computer | [Local setup](#local-setup) |
| Configure Google sign-in, uploads or alerts | [Configuration](#configuration) |
| Test or deploy a change | [Testing](#testing) · [Deployment](#deployment) |
| Resolve a common problem | [Troubleshooting](#troubleshooting) |

## Shopping and payments

1. **Browse the [shop](https://bujji-cellulars.netlify.app/shop).** Search by name or filter by brand, category, price and availability. You can browse before signing in.
2. **Choose a product.** Select the option you want, such as a colour or storage size. Check the available quantity. Another buyer may purchase the last unit while it is in your cart.
3. **Sign in when prompted.** Use your email and password or choose Google sign-in when available. Returning customers can reuse saved addresses.
4. **Review your [cart](https://bujji-cellulars.netlify.app/cart).** Check the quantity, apply a valid coupon and choose store pickup or home delivery. For delivery, check your city, PIN code and full street address.
5. **Check the final total.** Review discounts and fees before choosing a payment method.
6. **Track the order** in [My account](https://bujji-cellulars.netlify.app/account). If a cancellation option is available, submit the request and check the updated status. The store still needs to process the request.

### How payment works

| Method | What you do | What happens next |
| --- | --- | --- |
| UPI | Check the merchant name and amount. Pay using the QR code or a UPI app, then upload the payment screenshot. You can also enter the transaction reference (UTR). | Staff check the bank transaction and update the payment status. Uploading a screenshot alone does not confirm payment. |
| Cash on delivery (COD) | Choose cash if checkout offers it for your order total and location. | Pay when you receive the order. Staff record the cash collection separately. |

**UPI payment window.** Submit proof within 30 minutes of placing the order. If you leave checkout, open the order in My account to resume while the window is open. If the money left your bank account but the timer expired or the upload failed, **do not pay again**. Contact the store with the order number and transaction reference.

Enter your UPI PIN only inside your payment app. Never share a PIN, password or one-time code with store staff.

## Phone repairs

1. Open [Repairs](https://bujji-cellulars.netlify.app/repairs) and sign in when prompted.
2. Check your contact details. Enter the phone brand, model, issue and preferred date. Attach a photo if it helps explain the problem.
3. Submit the request and save the repair reference number.
4. Follow progress in your account. A booking means the store received the request. Wait for the store to confirm the diagnosis, estimate and pickup arrangements.

### Using the store on a phone

- **Install the app** from the install prompt or your browser's Add to Home Screen option, where supported.
- **Notifications** are optional. Enable device alerts to receive order, payment and repair updates. You can also check your account directly.
- **Location** is optional. Use the location button when entering an address, then check the result. You can enter your address manually if you decline permission.
- **Offline use** is limited. Reconnect before submitting orders, payments or repair bookings.

## Store operations

Open the [staff sign-in page](https://bujji-cellulars.netlify.app/admin/login) with your assigned staff account. Complete two-factor authentication if enabled. Customer sign-in does not grant staff access.

| Area | What staff use it for |
| --- | --- |
| Dashboard | Review today's collections, pending payments, open work and low stock. |
| Products | Add or edit products, images, prices, variants and visibility. |
| Inventory | Check physical stock, reserved units and adjustments. Release expired reservations when needed. |
| Orders | Review payment proof, handle cancellations and update pickup or delivery progress. |
| Quick Sale | Record an in-store sale, payment method and receipt so stock reflects the sale. |
| Repairs | Record walk-ins, diagnosis, estimates, advances, balances and handover. |
| Customers | Find a customer and review their order and repair activity. |
| Reports | Review sales and collections by date and export records. |
| Notifications | Review store alerts and configure device notifications. |
| Settings | Maintain store details, payment information, delivery options and account security. |

**Access levels.** Shop owners, admins and super admins have staff access. Staff account management, backup controls and storage retention changes require a super admin. A legacy admin account does not automatically have super admin privileges.

### Processing an order

- **UPI** — Match the amount and transaction reference against the merchant's bank records before verifying. If proof is unclear, request clearer evidence. Check the bank before asking a customer to retry.
- **COD** — Record cash collection before marking the order delivered. Check both payment and order status.
- **Pickup or delivery** — Use Ready for Pickup for collection at the store. Use Shipped for home delivery.
- **Refunds** — Process the transfer manually through the bank. Check the paid amount and keep the refund reference before updating the record. The admin button does not transfer money.
- **Repairs** — Save the final cost and check earlier payments before collecting the balance. For a ₹1,500 repair with a ₹500 advance, collect ₹1,000 at handover.

### Understanding stock

If the shop has five items and two are reserved for pending orders, three are available to sell. A reservation holds stock while payment is pending. A confirmed sale deducts stock. Cancellation or expiry can release a hold.

The payment deadline and the background cleanup run at different times. On Netlify, scheduled cleanup runs every six hours. Staff can also release expired reservations from the admin tools.

> **Operational limits on the current branch**  
> Reconcile refunds, COD collections and repair balances against receipts. Customer summaries use recent records and can include unpaid orders. Treat estimated profit as an estimate, especially after discounts, refunds or cost changes. Clear the cart before switching users on a shared device.

## Local setup

This section is for developers. Customers and staff can use the links above without installing development tools.

The app uses Next.js 16, React 19, TypeScript and Tailwind CSS. Prisma connects the app to PostgreSQL. The hosted setup uses Neon for PostgreSQL and Netlify for the web app.

### 1. Install the project

Install Git and Node.js 22 with npm. Use a separate development database or an isolated Neon branch.

```sh
git clone https://github.com/Tejamanoj/Bujji-Cellulars.git
cd Bujji-Cellulars
npm ci
```

### 2. Create your local configuration

Copy [`.env.example`](.env.example) to `.env` in the project root. If you already have a local file, edit it without overwriting it.

**Windows PowerShell**

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

**macOS or Linux**

```sh
test -f .env || cp .env.example .env
```

Set `DATABASE_URL` to your development PostgreSQL connection string and `AUTH_SECRET` to a unique random secret. Generate a secret locally with the following command and keep the output private.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Check the effective database host before running database commands. An existing shell variable can override the value in `.env`.

```sh
node --env-file=.env -e "console.log(new URL(process.env.DATABASE_URL).hostname)"
```

This prints only the host. It does not test credentials or database access.

### 3. Initialise an empty development database

**Only run these commands against a disposable development database.** The first synchronises the schema. The second creates sample records and development accounts. Never seed the live store.

```sh
npm run db:push
npm run db:seed
```

### 4. Start the app

```sh
npm run dev
```

Open [the local store](http://localhost:3000) or [local staff sign-in](http://localhost:3000/admin/login). See the [admin setup guide](docs/ADMIN_SETUP.md) for the local demo account. Keep demo credentials out of hosted environments.

## Configuration

Set only the values needed for your environment. Keep secrets in local environment files or the hosting provider's environment settings. Never commit credentials, database URLs, OAuth downloads or private keys. Values prefixed with `NEXT_PUBLIC_` are visible to browsers.

| Feature | Environment variables |
| --- | --- |
| Database and sessions | `DATABASE_URL`, `AUTH_SECRET` |
| Public site address | `NEXT_PUBLIC_SITE_URL` |
| Merchant UPI details | `STORE_UPI_ID`, `STORE_UPI_NAME` |
| Google customer sign-in | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` |
| Cloudinary image uploads | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Password reset email | `RESEND_API_KEY`, `EMAIL_FROM` |
| Web push notifications | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Scheduled stock cleanup | `CRON_SECRET` |
| GitHub backup workflow dispatch | `GITHUB_BACKUP_DISPATCH_TOKEN`, `GITHUB_REPO_SLUG` |

For Google sign-in, create a web OAuth client and add the exact local and deployed origins in Google Cloud. Add the public client ID to your environment even if it is missing from the example file. Rebuild after changing public variables.

The checkout documented here uses direct UPI and eligible cash payments. Razorpay variables in the example file are reserved for future integration.

## Testing

Run these checks from the repository root. The focused tests cover registration, checkout, payment rules and store workflows.

```sh
node --import tsx tests/test-registration-phone.mjs
node --import tsx tests/test-checkout-guards.mjs
node --import tsx tests/test-commercial-payments.mjs
node --import tsx tests/test-store-audit.mjs
npx tsc --noEmit
npm run lint
npm run build
```

A production build reads store data while generating pages. Use a reachable test database with the expected schema. After a successful build, run `npm start` to preview it locally.

Before releasing, test the following with separate customer and staff accounts on staging.

- [ ] Register, sign in, sign out and check saved addresses on mobile and desktop.
- [ ] Try an unavailable variant and verify that checkout blocks excess quantities.
- [ ] Test pickup, delivery, UPI proof review, COD collection and cancellation.
- [ ] Compare inventory before and after an online order and a counter sale.
- [ ] Book a repair, update it as staff and check the customer's view.
- [ ] Confirm that ordinary staff cannot change super-admin controls.

Use isolated test data for concurrency and load tests. See [Testing](docs/TESTING.md) and the [historical performance report](docs/SCALABILITY_REPORT.md).

## Deployment

[Netlify configuration](netlify.toml) specifies Node.js 22, the build command `npm run build`, the `.next` output directory and a scheduled function for expired reservations.

1. Configure separate database credentials for previews and production. Verify which database each environment uses.
2. Review the [Prisma schema](prisma/schema.prisma) and [SQL changes](prisma/migrations). Test necessary changes on staging and verify a recovery point before updating production.
3. Set the required environment values, deploy and check the build log. Confirm the published commit matches the one you tested.
4. Check the public shop, staff login, payment details, image uploads and scheduled cleanup. If migrating hosts, verify only one scheduler runs the cleanup job.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Windows reports `EPERM` under `.next` | Stop the project's development server and pause OneDrive sync. Keep the development folder outside synced folders if locks recur. |
| Prisma reports `P2022` or a missing column | Verify the database host and compare its schema with the current branch. Review missing SQL changes before applying them. |
| Build compiles but page generation fails | Check database availability, credentials and schema in the build environment. |
| Google sign-in is missing | Check the public client ID, allowed browser origin and most recent build. |
| The location or notification prompt does not appear | Check browser support and site permissions. A previously denied permission may need to be reset in browser settings. |
| A customer paid but the order is pending | Check the bank entry, screenshot and transaction reference before changing the status. |

## Where the code lives

| Path | Purpose |
| --- | --- |
| [Storefront](src/app/%28store%29) | Shopping, account, checkout and repair pages |
| [Admin](src/app/admin) | Staff sign-in and management screens |
| [API](src/app/api) | Server routes for accounts, orders, products and staff actions |
| [Components](src/components) | Shared interface, cart, notifications and installation prompts |
| [Store service](src/lib/data/store-service.ts) | Order, inventory, customer and repair logic |
| [Prisma](prisma) | Database models, SQL changes and development seed data |
| [Tests](tests) | Automated checks and staging utilities |
| [Netlify functions](netlify/functions) | Scheduled server tasks |
