-- Guests can't cancel an order whose payment staff flagged as a problem.
-- Those are settled at the counter so a wrong or missing payment isn't lost
-- in a self-service cancel.
create or replace function public.cancel_order_as_guest(p_public_id text)
returns public.order_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_status  public.order_status;
  v_payment public.payment_status;
begin
  select status, payment_status into v_status, v_payment
    from public.orders where public_id = p_public_id
    for update;

  if v_status is distinct from 'new' then
    raise exception 'CANNOT_CANCEL';
  end if;
  if v_payment = 'problem' then
    raise exception 'PAYMENT_PROBLEM';
  end if;

  update public.orders set status = 'cancelled'
    where public_id = p_public_id
    returning status into v_status;
  return v_status;
end $$;

revoke all on function public.cancel_order_as_guest(text) from public, anon, authenticated;
grant execute on function public.cancel_order_as_guest(text) to service_role;
