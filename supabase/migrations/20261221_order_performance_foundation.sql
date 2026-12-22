-- Performance foundation for busy restaurant ordering.
-- Safe additive migration: keeps existing orders and menu data unchanged.

create index if not exists orders_payment_status_idx
  on public.orders (payment_status);

create index if not exists order_items_menu_item_order_idx
  on public.order_items (menu_item_id, order_id);

create index if not exists order_items_order_id_idx
  on public.order_items (order_id);

-- Aggregate paid sales in PostgreSQL instead of transferring every paid order line
-- to the Next.js server on each public menu request.
create or replace view public.menu_item_sales_summary as
select
  oi.menu_item_id,
  coalesce(sum(oi.quantity), 0)::bigint as sold_quantity
from public.order_items oi
join public.orders o on o.id = oi.order_id
where o.payment_status = 'paid'
group by oi.menu_item_id;

comment on view public.menu_item_sales_summary is
  'Aggregated paid quantities per menu item for the public menu best-seller ranking.';
