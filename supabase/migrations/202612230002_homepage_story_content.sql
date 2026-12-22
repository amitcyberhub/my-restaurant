-- Editable customer-homepage story content and gallery categories.
alter table public.restaurant_gallery drop constraint if exists restaurant_gallery_category_check;
alter table public.restaurant_gallery add constraint restaurant_gallery_category_check
  check (category in ('Rooftop Moments','Warm Service','Family & Love','Food & Dishes','Offers & Events','Homepage Hero','Our Story','Our History','Our Moments','Our Visit'));

create table if not exists public.restaurant_home_sections (
  id uuid primary key default gen_random_uuid(),
  section_key text not null unique check (section_key in ('story','history','moments','visit')),
  eyebrow text not null default '',
  title text not null default '',
  description text not null default '',
  secondary_text text not null default '',
  quote text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.restaurant_home_sections enable row level security;
drop policy if exists "Public read restaurant home sections" on public.restaurant_home_sections;
create policy "Public read restaurant home sections" on public.restaurant_home_sections
for select to anon, authenticated using (true);
drop policy if exists "Owner manager edit restaurant home sections" on public.restaurant_home_sections;
create policy "Owner manager edit restaurant home sections" on public.restaurant_home_sections
for all to authenticated
using (public.current_staff_role() in ('owner','manager'))
with check (public.current_staff_role() in ('owner','manager'));

insert into public.restaurant_home_sections(section_key,eyebrow,title,description,secondary_text,quote)
values
('story','OUR STORY · OUR TABLE · YOUR MOMENTS','Where every meal becomes a memory.','We believe a restaurant is more than a place to eat. It is where families reconnect, friends laugh a little louder, and ordinary evenings turn into stories worth remembering.','From the first warm welcome to the last bite, we bring people together with comforting flavours, heartfelt hospitality and moments made to be shared.','Good food fills the table. Good company fills the heart.'),
('history','OUR HISTORY · ROOTED IN HOSPITALITY','A little history. A lot of heart.','Every memorable place begins with a simple idea: bring people together over food made with care. Our story is built around warm welcomes, familiar flavours and the joy of sharing a table.','With every guest and every gathering, a new chapter becomes part of our journey. Thank you for being in our story.','The best traditions are the ones we create together.'),
('moments','OUR MOMENTS · ROOFTOP · FAMILY · DINNER','Little moments. Lasting memories.','Sunset conversations, family dinners, birthday surprises and evenings under the open sky. These are the moments that make a meal unforgettable.','Come for the food. Stay for the laughter, the stories and the people around your table.','Some evenings deserve to be remembered.'),
('visit','OUR VISIT · YOUR TABLE IS WAITING','Come as you are. Leave with a smile.','Whether it is a relaxed family dinner, a catch-up with friends or a special celebration, we would love to welcome you.','Choose your time, reserve your table and let us take care of the rest.','Your next favourite memory might begin with a reservation.')
on conflict(section_key) do nothing;

notify pgrst, 'reload schema';
