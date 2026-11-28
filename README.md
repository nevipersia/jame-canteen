# J'ame Canteen

Phone-first food ordering for J'ame Canteen. Guests order from their table
(NFC tag or QR code) or ahead for pickup, and pay cash at the counter or by
GCash / MariBank QR with a receipt upload. One staff account runs the orders
board and the menu.

- **App:** Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4
- **Backend:** Supabase (Postgres + RLS, Auth, Storage, Realtime)
- **Hosting:** Vercel

## Setup

### 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com). Pick the Singapore region (closest to the Philippines).
2. **SQL editor:** run [`supabase/migrations/20261128000000_init.sql`](supabase/migrations/20261128000000_init.sql), then optionally [`supabase/seed.sql`](supabase/seed.sql) for a sample menu and Tables 1–10.
3. **Authentication → Sign In / Providers:** turn **off** "Allow new users to sign up". Only the one staff account should exist.
4. **Authentication → Users → Add user:** create the staff account (email + password, auto-confirm).
5. **SQL editor:** mark that account as staff:

   ```sql
   insert into public.staff (user_id)
   select id from auth.users where email = 'staff-email@example.com';
   ```

### 2. Local development

```bash
cp .env.example .env.local   # then fill in the three values
npm install
npm run dev
```

Open http://localhost:3000 for the guest site and http://localhost:3000/admin for staff.

### 3. Vercel

Import the repository in Vercel and add the same three environment variables
from `.env.example`. Every push to `main` deploys.

## How it fits together

| Area | Where |
|---|---|
| Database schema, RLS, storage buckets, order functions | `supabase/migrations/` |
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
- Payment receipts live in the private `receipts` bucket; only staff can view them.
- Guest status pages get live updates from a Realtime broadcast on
  `order:<public_id>`; the id is a random 32-character token.

## Build phases

1. ~~Foundation: app, schema, auth, deploy~~
2. Menu and cart (with NFC/QR table links)
3. Checkout and payments (cash, GCash/MariBank QR, receipt upload, confirm sheet)
4. Staff orders board (accept/reject with reason, receipt check, statuses)
5. Customer live order status
6. Admin tools (menu manager, settings, tables and QR/NFC links, daily summary)
7. Polish and testing on real phones and NFC tags
