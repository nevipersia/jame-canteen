-- Explicit table privileges. Newer Supabase projects don't grant the API
-- roles access to new tables automatically, and RLS only filters rows a
-- role can already reach. Keep these as narrow as each role needs.

-- Guests (publishable key, not signed in): read the live menu and settings.
grant select on public.categories, public.menu_items, public.settings to anon;
-- The menu RLS policies call is_staff(); for guests it simply returns false.
grant execute on function public.is_staff() to anon;

-- Signed-in users. RLS policies still require public.is_staff() for
-- everything beyond the public menu and settings.
grant select on public.categories, public.menu_items, public.settings,
                public.dining_tables, public.orders, public.order_items,
                public.staff
  to authenticated;
grant insert, update, delete on public.categories, public.menu_items, public.dining_tables
  to authenticated;
grant update on public.settings, public.orders to authenticated;

-- Server-side secret key (bypasses RLS; used only in server code).
grant all on all tables in schema public to service_role;
