# J'ame Canteen

Phone-first food ordering for J'ame Canteen. Guests order from their table
(NFC tag or QR code) or ahead for pickup, and pay cash at the counter or by
GCash / MariBank QR with a receipt upload. One staff account runs the orders
board, the menu and the settings.

**Live:** https://jame-canteen.vercel.app · Staff: https://jame-canteen.vercel.app/admin

- **App:** Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4
- **Backend:** Supabase (Postgres + RLS, Auth, Storage, Realtime)
- **Hosting:** Vercel

## How it works

**Guests**

1. Tap the table's NFC tag or scan its QR sticker (dine-in), or open the site
   directly (pickup).
2. Add items to the cart, enter a name, and choose cash, GCash or MariBank.
3. For GCash / MariBank: the app shows the exact amount and the canteen's QR.
   A receipt screenshot must be uploaded before the order can be placed.
4. Confirm the order, then follow its status live: Placed → Preparing →
   Ready → Served / Picked up. Guests can cancel while it's still new.

**Staff** (`/admin`)

| Page | What it's for |
|---|---|
| **Orders** | Live board with a chime for new orders. Accept, reject (a reason is required), mark ready, complete. Check receipts and reference numbers, mark cash paid, track refunds. Open/close the canteen. |
| **Menu** | Add and edit items (photos optional), mark items sold out, archive, manage and reorder categories. |
| **Today** | Money received by payment method, order counts, most-ordered items, and a "before closing up" checklist. Browse earlier days. |
| **Settings** | Pickup instructions, GCash / MariBank QR codes and account names, and **Tables** (QR stickers, NFC links, print sheet). |

QR-paid orders go to the kitchen right away; staff confirm the receipt in
parallel and can flag a payment problem.

## Setup

### 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com). Pick the Singapore region (closest to the Philippines).
2. **SQL editor:** run the migrations in order:
   1. [`20261128000000_init.sql`](supabase/migrations/20261128000000_init.sql): schema, RLS, order functions, storage buckets, Realtime
   2. [`20261128010000_grants.sql`](supabase/migrations/20261128010000_grants.sql): table permissions (newer Supabase projects don't grant them by default)
   3. [`20261128020000_checkout.sql`](supabase/migrations/20261128020000_checkout.sql): price-change check and item order for checkout
   4. [`20261128030000_guest_cancel.sql`](supabase/migrations/20261128030000_guest_cancel.sql): guests can't cancel an order with a payment problem

   Optionally run [`supabase/seed.sql`](supabase/seed.sql) for a sample menu and Tables 1–10.
3. **Authentication → Sign In / Providers:** turn **off** "Allow new users to sign up". Only the one staff account should exist.
4. **Authentication → Users → Add user:** create the staff account (email + password, auto-confirm).
5. **SQL editor:** mark that account as staff:

   ```sql
   insert into public.staff (user_id)
   select id from auth.users where email = 'staff-email@example.com';
   ```

6. **Authentication → URL Configuration:** set **Site URL** to the live address
   (`https://jame-canteen.vercel.app`).

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from
**Project Settings → API Keys** (and the project URL, without `/rest/v1/`):

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_…`). Server only; never share it or commit it. |

### 3. Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000 for the guest site and http://localhost:3000/admin for staff.

### 4. Vercel

1. Import the GitHub repository in Vercel.
2. [`vercel.json`](vercel.json) sets the framework to Next.js and runs the
   server in Singapore (`sin1`), next to the Supabase project. (If the
   framework were "Other", Vercel would serve only `public/` and every page
   would return 404 NOT_FOUND.)
3. **Settings → Environment Variables:** add the three variables above.
4. Every push to `main` deploys.

## Going live checklist

- [ ] Upload the real GCash and MariBank QR codes in **Settings**
- [ ] Enter the real menu in **Menu**
- [ ] Print table stickers and write NFC tags from **Settings → Tables** on the
      **live site** (links made on `localhost` only work on that computer)
- [ ] Clear test orders and test data
- [ ] Place a test order on a real phone through each payment method

To write an NFC tag: open a table in **Settings → Tables**, tap **Copy link for
NFC tag**, then write it as a URL record with an app like NFC Tools. If a
sticker is copied or taken, use **New link**. The old QR and tag stop working
right away.

## Code map

| Area | Where |
|---|---|
| Database schema, RLS, storage buckets, order functions | `supabase/migrations/` |
| Guest pages (menu, table links, cart, checkout, order status) | `src/app/(shop)/` |
| Staff pages and Server Actions | `src/app/admin/` |
| UI components | `src/components/` (`menu`, `cart`, `checkout`, `order`, `staff`, `ui`) |
| Data loading and helpers | `src/lib/` |
| Supabase clients (browser, server, admin) | `src/lib/supabase/` |
| Staff session refresh and `/admin` redirect | `src/proxy.ts` |
| Staff check for pages and Server Actions | `src/lib/auth.ts` → `requireStaff()` |
| Brand colors and fonts | `src/app/globals.css`, `public/brand/` |

**Security model**

- Guests never query tables directly. Server code calls `place_order`,
  `get_order_for_guest`, `cancel_order_as_guest` and `get_table_by_token`
  with the secret key; these functions validate input and compute prices
  from the database.
- Staff access goes through RLS: a signed-in user must also be listed in
  `public.staff`.
- Payment receipts live in the private `receipts` bucket and are shown to
  staff through short-lived signed URLs.
- Staff actions only apply if the order is still in the expected state, so
  double taps or two phones can't apply a change twice.
- Guest status pages get live updates from a Realtime broadcast on
  `order:<public_id>`; the id is a random 32-character token.
- Menu and settings pages are cached and refreshed instantly whenever staff
  change them.

## Build phases

1. ~~Foundation: app, schema, auth, deploy~~
2. ~~Menu and cart (with NFC/QR table links)~~
3. ~~Checkout and payments (cash, GCash/MariBank QR, receipt upload, confirm sheet)~~
4. ~~Staff orders board (accept/reject with reason, receipt check, statuses)~~
5. ~~Customer live order status~~
6. ~~Admin tools (menu manager, settings, tables and QR/NFC links, daily summary)~~
7. Polish and testing on real phones and NFC tags
