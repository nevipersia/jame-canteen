-- J'ame canteen: initial schema
-- Guests never touch tables directly. They go through Next.js server code,
-- which calls the security-definer functions below with the secret key.
-- The single staff account works through RLS as an authenticated user
-- listed in public.staff.

------------------------------------------------------------------------------
-- Types
------------------------------------------------------------------------------
create type public.fulfillment_type as enum ('pickup', 'table');
create type public.payment_method   as enum ('cash', 'gcash', 'maribank');
create type public.payment_status   as enum ('unpaid', 'pending_review', 'paid', 'problem');
create type public.order_status     as enum ('new', 'preparing', 'ready', 'completed', 'rejected', 'cancelled');
create type public.refund_status    as enum ('none', 'owed', 'refunded');
create type public.rejection_reason as enum ('sold_out', 'payment_problem', 'busy_or_closing', 'other');
create type public.payment_problem_reason as enum ('wrong_amount', 'unclear', 'duplicate', 'other');

------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Random URL-safe token (32 hex chars, 122 bits of randomness).
create or replace function public.random_token()
returns text language sql volatile as $$
  select replace(gen_random_uuid()::text, '-', '')
$$;

-- Canteen's local business day (orders are numbered per day).
create or replace function public.manila_today()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Manila')::date
$$;

------------------------------------------------------------------------------
-- Staff
------------------------------------------------------------------------------
create table public.staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()))
$$;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to authenticated;

create policy "staff can see own row" on public.staff
  for select to authenticated using (user_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Settings (single row)
------------------------------------------------------------------------------
create table public.settings (
  id                    smallint primary key default 1 check (id = 1),
  is_open               boolean not null default false,
  gcash_enabled         boolean not null default true,
  gcash_qr_path         text,
  gcash_account_name    text,
  gcash_number_hint     text,          -- e.g. '0917 ••• 4521'
  maribank_enabled      boolean not null default true,
  maribank_qr_path      text,
  maribank_account_name text,
  maribank_number_hint  text,
  pickup_message        text,
  updated_at            timestamptz not null default now()
);
insert into public.settings (id) values (1);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
alter table public.settings enable row level security;

create policy "anyone can read settings" on public.settings
  for select to anon, authenticated using (true);
create policy "staff can update settings" on public.settings
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

------------------------------------------------------------------------------
-- Menu
------------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 40),
  sort_order  integer not null default 0,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.categories enable row level security;

create table public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.categories (id),
  name         text not null check (char_length(name) between 1 and 60),
  description  text check (char_length(description) <= 200),
  price_cents  integer not null check (price_cents >= 0),
  image_path   text,                       -- optional photo in 'menu-images'
  is_available boolean not null default true,   -- false = sold out today
  is_archived  boolean not null default false,  -- hidden; kept for old orders
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index menu_items_category_idx on public.menu_items (category_id, sort_order);
create trigger menu_items_updated_at before update on public.menu_items
  for each row execute function public.set_updated_at();
alter table public.menu_items enable row level security;

create policy "anyone can read live categories" on public.categories
  for select to anon, authenticated using (not is_archived or (select public.is_staff()));
create policy "staff manage categories" on public.categories
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "anyone can read live menu items" on public.menu_items
  for select to anon, authenticated using (not is_archived or (select public.is_staff()));
create policy "staff manage menu items" on public.menu_items
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

------------------------------------------------------------------------------
-- Tables (NFC / QR)
------------------------------------------------------------------------------
create table public.dining_tables (
  id         uuid primary key default gen_random_uuid(),
  label      text not null unique check (char_length(label) between 1 and 20),
  token      text not null unique default public.random_token(),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.dining_tables enable row level security;
create policy "staff manage tables" on public.dining_tables
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

------------------------------------------------------------------------------
-- Orders
------------------------------------------------------------------------------
create table public.orders (
  id                     uuid primary key default gen_random_uuid(),
  public_id              text not null unique default public.random_token(),
  business_date          date not null default public.manila_today(),
  order_number           integer not null,
  customer_name          text not null check (char_length(btrim(customer_name)) between 1 and 40),
  fulfillment            public.fulfillment_type not null,
  table_id               uuid references public.dining_tables (id),
  total_cents            integer not null check (total_cents >= 0),

  status                 public.order_status not null default 'new',
  accepted_at            timestamptz,
  ready_at               timestamptz,
  completed_at           timestamptz,
  rejected_at            timestamptz,
  rejection_reason       public.rejection_reason,
  rejection_note         text check (char_length(rejection_note) <= 200),
  cancelled_at           timestamptz,

  payment_method         public.payment_method not null,
  payment_status         public.payment_status not null,
  receipt_path           text,             -- object in private 'receipts' bucket
  payment_reference      text,             -- typed by staff from the receipt
  payment_confirmed_at   timestamptz,
  payment_problem_reason public.payment_problem_reason,
  payment_problem_note   text check (char_length(payment_problem_note) <= 200),

  refund_status          public.refund_status not null default 'none',
  refunded_at            timestamptz,

  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  unique (business_date, order_number),
  constraint table_matches_fulfillment check ((fulfillment = 'table') = (table_id is not null)),
  constraint receipt_required_for_ewallet check (payment_method = 'cash' or receipt_path is not null),
  constraint rejection_has_reason check (status <> 'rejected' or rejection_reason is not null),
  constraint other_reason_has_note check (
    rejection_reason is distinct from 'other' or char_length(btrim(coalesce(rejection_note, ''))) > 0
  ),
  constraint problem_has_reason check (payment_status <> 'problem' or payment_problem_reason is not null)
);
create index orders_board_idx on public.orders (business_date, status, created_at);
-- Same e-wallet reference number can't confirm two orders.
create unique index orders_payment_reference_uniq
  on public.orders (payment_method, payment_reference) where payment_reference is not null;

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  menu_item_id     uuid references public.menu_items (id) on delete set null,
  name             text not null,          -- snapshot at order time
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity         integer not null check (quantity between 1 and 50),
  note             text check (char_length(note) <= 120),
  line_total_cents integer generated always as (unit_price_cents * quantity) stored
);
create index order_items_order_idx on public.order_items (order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "staff read orders" on public.orders
  for select to authenticated using ((select public.is_staff()));
create policy "staff update orders" on public.orders
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff read order items" on public.order_items
  for select to authenticated using ((select public.is_staff()));

-- Daily order number (1, 2, 3… per Manila business day).
create or replace function public.assign_order_number()
returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('order_number:' || new.business_date::text));
  select coalesce(max(order_number), 0) + 1 into new.order_number
    from public.orders where business_date = new.business_date;
  return new;
end $$;
create trigger orders_assign_number before insert on public.orders
  for each row when (new.order_number is null)
  execute function public.assign_order_number();

-- Timestamps and refund bookkeeping on status changes.
create or replace function public.orders_on_change()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();

  if new.status is distinct from old.status then
    case new.status
      when 'preparing' then new.accepted_at  = coalesce(new.accepted_at, now());
      when 'ready'     then new.ready_at     = coalesce(new.ready_at, now());
      when 'completed' then new.completed_at = coalesce(new.completed_at, now());
      when 'rejected'  then new.rejected_at  = coalesce(new.rejected_at, now());
      when 'cancelled' then new.cancelled_at = coalesce(new.cancelled_at, now());
      else null;
    end case;

    -- E-wallet money already sent for an order that won't be served → refund owed.
    if new.status in ('rejected', 'cancelled')
       and new.payment_method <> 'cash'
       and new.payment_status in ('pending_review', 'paid')
       and new.refund_status = 'none' then
      new.refund_status = 'owed';
    end if;
  end if;

  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    new.payment_confirmed_at = coalesce(new.payment_confirmed_at, now());
  end if;

  if new.refund_status = 'refunded' and old.refund_status is distinct from 'refunded' then
    new.refunded_at = coalesce(new.refunded_at, now());
  end if;

  return new;
end $$;
create trigger orders_on_change before update on public.orders
  for each row execute function public.orders_on_change();

------------------------------------------------------------------------------
-- Guest functions (called by Next.js server code with the secret key only)
------------------------------------------------------------------------------

-- Places an order. Prices come from the database, never from the browser.
-- p_items: [{ "menu_item_id": uuid, "quantity": int, "note": text? }, ...]
create or replace function public.place_order(
  p_customer_name  text,
  p_table_token    text,
  p_payment_method public.payment_method,
  p_receipt_path   text,
  p_items          jsonb
)
returns table (public_id text, order_number integer, total_cents integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_settings public.settings;
  v_table_id uuid;
  v_order_id uuid;
  v_total    integer := 0;
  v_item     jsonb;
  v_menu     public.menu_items;
  v_qty      integer;
begin
  select * into v_settings from public.settings where id = 1;
  if not v_settings.is_open then
    raise exception 'CANTEEN_CLOSED';
  end if;

  if p_payment_method = 'gcash' and not v_settings.gcash_enabled
     or p_payment_method = 'maribank' and not v_settings.maribank_enabled then
    raise exception 'PAYMENT_METHOD_UNAVAILABLE';
  end if;

  if p_payment_method <> 'cash' and coalesce(p_receipt_path, '') = '' then
    raise exception 'RECEIPT_REQUIRED';
  end if;

  if p_table_token is not null then
    select id into v_table_id from public.dining_tables
      where token = p_table_token and is_active;
    if v_table_id is null then
      raise exception 'UNKNOWN_TABLE';
    end if;
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_ORDER';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'TOO_MANY_ITEMS';
  end if;

  insert into public.orders (customer_name, fulfillment, table_id, total_cents,
                             payment_method, payment_status, receipt_path)
  values (btrim(p_customer_name),
          case when v_table_id is null then 'pickup' else 'table' end::public.fulfillment_type,
          v_table_id, 0, p_payment_method,
          case when p_payment_method = 'cash' then 'unpaid' else 'pending_review' end::public.payment_status,
          nullif(p_receipt_path, ''))
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'BAD_QUANTITY';
    end if;

    select * into v_menu from public.menu_items
      where id = (v_item ->> 'menu_item_id')::uuid
      for share;
    if v_menu.id is null or v_menu.is_archived then
      raise exception 'UNKNOWN_ITEM';
    end if;
    if not v_menu.is_available then
      raise exception 'SOLD_OUT:%', v_menu.name;
    end if;

    insert into public.order_items (order_id, menu_item_id, name, unit_price_cents, quantity, note)
    values (v_order_id, v_menu.id, v_menu.name, v_menu.price_cents, v_qty,
            nullif(btrim(left(v_item ->> 'note', 120)), ''));

    v_total := v_total + v_menu.price_cents * v_qty;
  end loop;

  update public.orders o set total_cents = v_total where o.id = v_order_id;

  return query
    select o.public_id, o.order_number, o.total_cents from public.orders o where o.id = v_order_id;
end $$;

-- What a guest may see about their own order (looked up by the secret public_id).
create or replace function public.get_order_for_guest(p_public_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'public_id',        o.public_id,
    'order_number',     o.order_number,
    'customer_name',    o.customer_name,
    'fulfillment',      o.fulfillment,
    'table_label',      t.label,
    'total_cents',      o.total_cents,
    'status',           o.status,
    'payment_method',   o.payment_method,
    'payment_status',   o.payment_status,
    'rejection_reason', o.rejection_reason,
    'rejection_note',   o.rejection_note,
    'refund_status',    o.refund_status,
    'created_at',       o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', i.name, 'quantity', i.quantity,
               'unit_price_cents', i.unit_price_cents, 'note', i.note)
             order by i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  left join public.dining_tables t on t.id = o.table_id
  where o.public_id = p_public_id
$$;

-- Guests may cancel only before the kitchen accepts.
create or replace function public.cancel_order_as_guest(p_public_id text)
returns public.order_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.order_status;
begin
  update public.orders set status = 'cancelled'
    where public_id = p_public_id and status = 'new'
    returning status into v_status;
  if v_status is null then
    raise exception 'CANNOT_CANCEL';
  end if;
  return v_status;
end $$;

-- Resolve an NFC/QR table token to its label (for the menu header).
create or replace function public.get_table_by_token(p_token text)
returns table (label text)
language sql stable security definer set search_path = ''
as $$
  select label from public.dining_tables where token = p_token and is_active
$$;

revoke all on function public.place_order(text, text, public.payment_method, text, jsonb) from public, anon, authenticated;
revoke all on function public.get_order_for_guest(text)   from public, anon, authenticated;
revoke all on function public.cancel_order_as_guest(text) from public, anon, authenticated;
revoke all on function public.get_table_by_token(text)    from public, anon, authenticated;
grant execute on function public.place_order(text, text, public.payment_method, text, jsonb) to service_role;
grant execute on function public.get_order_for_guest(text)   to service_role;
grant execute on function public.cancel_order_as_guest(text) to service_role;
grant execute on function public.get_table_by_token(text)    to service_role;

------------------------------------------------------------------------------
-- Realtime
------------------------------------------------------------------------------
-- Staff board: Postgres Changes on orders (filtered by the RLS policies above).
alter publication supabase_realtime add table public.orders;

-- Guest status page: a public broadcast on topic 'order:<public_id>'.
-- The public_id is unguessable, and the payload carries only what the
-- guest's own page shows.
create or replace function public.broadcast_order_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'status',           new.status,
      'payment_status',   new.payment_status,
      'rejection_reason', new.rejection_reason,
      'rejection_note',   new.rejection_note,
      'refund_status',    new.refund_status
    ),
    'order_updated',
    'order:' || new.public_id,
    false
  );
  return null;
end $$;
create trigger orders_broadcast after update on public.orders
  for each row
  when (old.status is distinct from new.status
     or old.payment_status is distinct from new.payment_status
     or old.refund_status is distinct from new.refund_status)
  execute function public.broadcast_order_update();

------------------------------------------------------------------------------
-- Storage
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('menu-images', 'menu-images', true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('payment-qr',  'payment-qr',  true,  2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('receipts',    'receipts',    false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

-- Staff upload/replace/delete menu photos and payment QR images.
-- (Public buckets serve files to everyone without a select policy.)
create policy "staff write public images" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('menu-images', 'payment-qr') and (select public.is_staff()));
create policy "staff update public images" on storage.objects
  for update to authenticated
  using (bucket_id in ('menu-images', 'payment-qr') and (select public.is_staff()));
create policy "staff delete public images" on storage.objects
  for delete to authenticated
  using (bucket_id in ('menu-images', 'payment-qr') and (select public.is_staff()));
create policy "staff list public images" on storage.objects
  for select to authenticated
  using (bucket_id in ('menu-images', 'payment-qr') and (select public.is_staff()));

-- Receipts: guests upload through a signed upload URL made by the server;
-- only staff can read them.
create policy "staff read receipts" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (select public.is_staff()));
