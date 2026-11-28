-- Checkout hardening
-- 1. place_order takes the total the guest saw. If prices changed in the
--    meantime it refuses (PRICE_CHANGED), so nobody sends GCash/MariBank
--    money for a total that no longer matches the order.
-- 2. A receipt image can back only one order.
-- 3. Order items keep the order they were added in.

create unique index orders_receipt_path_uniq
  on public.orders (receipt_path) where receipt_path is not null;

alter table public.order_items add column position smallint not null default 0;

drop function public.place_order(text, text, public.payment_method, text, jsonb);

create or replace function public.place_order(
  p_customer_name        text,
  p_table_token          text,
  p_payment_method       public.payment_method,
  p_receipt_path         text,
  p_items                jsonb,
  p_expected_total_cents integer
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
  v_pos      smallint := 0;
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
          case when p_payment_method = 'cash' then null else nullif(p_receipt_path, '') end)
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

    v_pos := v_pos + 1;
    insert into public.order_items (order_id, menu_item_id, name, unit_price_cents, quantity, note, position)
    values (v_order_id, v_menu.id, v_menu.name, v_menu.price_cents, v_qty,
            nullif(btrim(left(v_item ->> 'note', 120)), ''), v_pos);

    v_total := v_total + v_menu.price_cents * v_qty;
  end loop;

  if p_expected_total_cents is distinct from v_total then
    raise exception 'PRICE_CHANGED:%', v_total;
  end if;

  update public.orders o set total_cents = v_total where o.id = v_order_id;

  return query
    select o.public_id, o.order_number, o.total_cents from public.orders o where o.id = v_order_id;
end $$;

revoke all on function public.place_order(text, text, public.payment_method, text, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.place_order(text, text, public.payment_method, text, jsonb, integer)
  to service_role;

-- Guest view: items in the order they were added.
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
             order by i.position, i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  left join public.dining_tables t on t.id = o.table_id
  where o.public_id = p_public_id
$$;
