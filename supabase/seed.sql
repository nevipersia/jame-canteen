-- Sample data for development. Replace with the real menu before launch.
-- Run once on an empty database (Supabase dashboard → SQL editor, or
-- `supabase db reset` locally, which runs migrations then this file).

with cats as (
  insert into public.categories (name, sort_order) values
    ('Rice meals', 1),
    ('Silog', 2),
    ('Halo-halo and desserts', 3),
    ('Drinks', 4)
  returning id, name
)
insert into public.menu_items (category_id, name, description, price_cents, sort_order)
select c.id, m.name, m.description, m.price_cents, m.sort_order
from cats c
join (values
  ('Rice meals', 'Chicken adobo', 'With rice and egg', 8500, 1),
  ('Rice meals', 'Pork sisig', 'Sizzling, with rice', 9500, 2),
  ('Rice meals', 'Lechon kawali', 'With rice and liver sauce', 11000, 3),
  ('Silog', 'Tapsilog', 'Beef tapa, garlic rice, egg', 9000, 1),
  ('Silog', 'Longsilog', 'Longganisa, garlic rice, egg', 8000, 2),
  ('Halo-halo and desserts', 'Halo-halo', 'Regular', 6500, 1),
  ('Halo-halo and desserts', 'Leche flan', null, 4000, 2),
  ('Drinks', 'Iced tea', '16 oz', 3000, 1),
  ('Drinks', 'Bottled water', null, 2000, 2)
) as m(category, name, description, price_cents, sort_order) on m.category = c.name;

insert into public.dining_tables (label)
select 'Table ' || n from generate_series(1, 10) as n;

update public.settings set
  is_open = true,
  gcash_account_name = 'J''ame Canteen',
  maribank_account_name = 'J''ame Canteen',
  pickup_message = 'Collect at the counter when your number is called.'
where id = 1;
