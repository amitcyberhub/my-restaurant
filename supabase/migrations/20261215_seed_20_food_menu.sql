-- Starter food menu: adds the 20 bundled food-library dishes to the live menu.
-- Safe to rerun: existing dish prices are preserved; images/categories/details are refreshed.
-- Newly inserted prices are starter estimates and can be edited in Owner/Manager > Restaurant Management.

create extension if not exists pgcrypto;
alter table public.menu_items add column if not exists category text not null default 'Veg';
alter table public.menu_items add column if not exists image_url text;
alter table public.menu_items add column if not exists food_type text not null default 'veg';
alter table public.menu_items add column if not exists stock_quantity integer;
alter table public.menu_items add column if not exists is_new boolean not null default false;
alter table public.menu_items add column if not exists prep_minutes integer not null default 15;
alter table public.menu_items add column if not exists smart_tags text[] not null default '{}';
create unique index if not exists menu_items_name_unique on public.menu_items (lower(name));

insert into public.menu_items
  (name, description, category, price, image_url, food_type, is_available, stock_quantity, is_new, prep_minutes, smart_tags)
values
 ('Paneer Butter Masala','Paneer cubes in a rich, creamy tomato gravy.','Veg',220,'/food-library/paneer-butter-masala.webp','veg',true,null,false,20,array['Paneer','Popular']),
 ('Shahi Paneer','Soft paneer in a smooth, mildly spiced royal gravy.','Veg',230,'/food-library/shahi-paneer.webp','veg',true,null,false,20,array['Paneer']),
 ('Dal Makhani','Slow-cooked black lentils finished with a creamy touch.','Veg',190,'/food-library/dal-makhani.webp','veg',true,null,false,20,array['Dal']),
 ('Chole Masala','North Indian chickpea curry with aromatic spices.','Veg',160,'/food-library/chole-masala.webp','veg',true,null,false,18,array['Classic']),
 ('Kadai Paneer','Paneer tossed with capsicum and kadai masala.','Veg',220,'/food-library/kadai-paneer.webp','veg',true,null,false,20,array['Paneer','Spicy']),
 ('Veg Biryani','Fragrant basmati rice cooked with seasonal vegetables.','Veg',180,'/food-library/veg-biryani.webp','veg',true,null,false,20,array['Rice']),
 ('Jeera Rice','Steamed basmati rice tempered with cumin.','Veg',120,'/food-library/jeera-rice.webp','veg',true,null,false,12,array['Rice']),
 ('Garlic Naan','Soft naan finished with garlic and herbs.','Veg',50,'/food-library/garlic-naan.webp','veg',true,null,false,10,array['Bread']),
 ('Tandoori Roti','Whole-wheat tandoori roti.','Veg',20,'/food-library/tandoori-roti.webp','veg',true,null,false,8,array['Bread']),
 ('Masala Dosa','Crisp dosa with a spiced potato filling.','Veg',120,'/food-library/masala-dosa.webp','veg',true,null,false,15,array['South Indian']),
 ('Samosa','Crisp pastry filled with spiced potatoes.','Snacks',30,'/food-library/samosa.webp','veg',true,null,false,8,array['Snack']),
 ('Paneer Tikka','Marinated paneer grilled with aromatic spices.','Snacks',200,'/food-library/paneer-tikka.webp','veg',true,null,false,18,array['Paneer','Tandoor']),
 ('Spring Rolls','Crispy vegetable spring rolls.','Snacks',120,'/food-library/spring-rolls.webp','veg',true,null,false,12,array['Snack']),
 ('French Fries','Golden, crisp potato fries.','Snacks',100,'/food-library/french-fries.webp','veg',true,null,false,10,array['Snack']),
 ('Veg Pizza','Vegetable pizza with cheese and house seasoning.','Snacks',220,'/food-library/veg-pizza.webp','veg',true,null,false,18,array['Pizza']),
 ('Chicken Biryani','Aromatic basmati rice served with chicken.','Non-Veg',240,'/food-library/chicken-biryani.webp','non-veg',true,null,false,25,array['Chicken','Rice']),
 ('Butter Chicken','Chicken in a creamy tomato and butter gravy.','Non-Veg',260,'/food-library/butter-chicken.webp','non-veg',true,null,false,25,array['Chicken']),
 ('Chicken Tikka','Spiced chicken pieces grilled until tender.','Non-Veg',230,'/food-library/chicken-tikka.webp','non-veg',true,null,false,20,array['Chicken','Tandoor']),
 ('Grilled Sandwich','Toasted sandwich with a savoury vegetable filling.','Snacks',140,'/food-library/grilled-sandwich.webp','veg',true,null,false,12,array['Snack']),
 ('Mint Lime Cooler','Refreshing lime and mint cooler.','Water & Drinks',70,'/food-library/mint-lime-cooler.webp','veg',true,null,false,5,array['Cold Drink'])
on conflict (lower(name)) do update set
  description=excluded.description,
  category=excluded.category,
  image_url=excluded.image_url,
  food_type=excluded.food_type,
  is_available=true,
  prep_minutes=excluded.prep_minutes,
  smart_tags=excluded.smart_tags;
