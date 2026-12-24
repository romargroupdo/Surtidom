-- RLS en todas las tablas + permisos explicitos. Sin permiso y sin politica no hay acceso.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on all sequences in schema public from public, anon, authenticated;
grant usage, select on all sequences in schema public to service_role;
grant update, delete, truncate on public.audit_log to service_role; -- el disparador lo impide igual
revoke update, delete, truncate on public.audit_log from service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.review_business to authenticated;
grant execute on function public.hit_rate_limit to service_role;

-- ---------- 1. Lectura publica, escritura del administrador ----------
do $$
declare r record;
begin
  for r in select * from (values
    ('provinces', 'true'),
    ('municipalities', 'true'),
    ('brands', 'true'),
    ('sellers', 'is_active'),
    ('categories', 'is_active'),
    ('products', 'is_active'),
    ('product_variants', 'is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active)'),
    ('product_images', 'exists (select 1 from public.products p where p.id = product_id and p.is_active)'),
    ('bundle_items', 'exists (select 1 from public.product_variants v where v.id = bundle_variant_id and v.is_active)'),
    ('shipping_zones', 'is_active'),
    ('shipping_zone_areas', 'exists (select 1 from public.shipping_zones z where z.id = zone_id and z.is_active)'),
    ('payment_methods', 'is_active and is_configured'),
    ('banners', 'is_active and coalesce(starts_at <= now(), true) and coalesce(ends_at > now(), true)'),
    ('store_settings', 'is_public'),
    ('help_pages', 'true')
  ) as v(tabla, visible) loop
    execute format('grant select on public.%I to anon, authenticated', r.tabla);
    execute format('grant insert, update, delete on public.%I to authenticated', r.tabla);
    execute format('create policy lectura_publica on public.%I for select to anon, authenticated using (%s)', r.tabla, r.visible);
    execute format('create policy admin_todo on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', r.tabla);
  end loop;
end $$;
create policy almacen_lee on public.products for select to authenticated using ((select private.is_operator()));
create policy almacen_lee on public.product_variants for select to authenticated using ((select private.is_operator()));
create policy almacen_lee on public.product_images for select to authenticated using ((select private.is_operator()));

-- ---------- 2. Solo administrador ----------
do $$
declare t text;
begin
  foreach t in array array['variant_costs', 'wholesale_rules', 'price_tiers', 'business_prices', 'coupons',
                           'warehouses', 'staff_members'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_todo on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
  foreach t in array array['order_item_costs', 'shipment_costs', 'payment_fees', 'coupon_redemptions',
                           'fiscal_documents', 'notifications', 'audit_log'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy admin_lee on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- ---------- 3. Precios al por mayor: solo negocio aprobado ----------
create policy negocio_aprobado_lee on public.wholesale_rules for select to authenticated
  using ((select private.approved_business_id()) is not null);
create policy negocio_aprobado_lee on public.price_tiers for select to authenticated
  using ((select private.approved_business_id()) is not null);
create policy negocio_propio_lee on public.business_prices for select to authenticated
  using (business_id = (select private.approved_business_id()));

-- ---------- 4. Personas ----------
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy propio_lee on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy propio_edita on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy propio_lee on public.staff_members for select to authenticated using (user_id = (select auth.uid()));

grant select on public.businesses to authenticated;
grant insert (user_id, name, tax_id, phone, address, business_type) on public.businesses to authenticated;
grant update (name, tax_id, phone, address, business_type) on public.businesses to authenticated;
create policy propio_lee on public.businesses for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy propio_solicita on public.businesses for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pendiente');
create policy propio_corrige on public.businesses for update to authenticated
  using (user_id = (select auth.uid()) and status in ('pendiente', 'rechazado'))
  with check (user_id = (select auth.uid()) and status = 'pendiente');

grant select, insert, update, delete on public.addresses to authenticated;
create policy propio_todo on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy admin_lee on public.addresses for select to authenticated using ((select private.is_admin()));

grant select, insert, delete on public.favorites to authenticated;
create policy propio_todo on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.carts to authenticated;
create policy propio_todo on public.carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.cart_items to authenticated;
create policy propio_todo on public.cart_items for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));

-- ---------- 5. Pedidos: el navegador solo lee ----------
grant select on public.orders, public.order_items, public.order_status_history, public.shipments,
  public.returns, public.payments, public.payment_proofs to authenticated;
create policy lee_su_pedido on public.orders for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.is_operator())
  or (courier_id = (select auth.uid()) and (select private.staff_role()) = 'repartidor'));
create policy lee_su_pedido on public.order_items for select to authenticated using (private.can_read_order(order_id));
create policy lee_su_pedido on public.order_status_history for select to authenticated using (private.can_read_order(order_id));
create policy lee_su_pedido on public.shipments for select to authenticated using (private.can_read_order(order_id));
create policy lee_su_pedido on public.returns for select to authenticated using (private.owns_or_operates_order(order_id));
create policy lee_su_pago on public.payments for select to authenticated using (
  (select private.is_admin())
  or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy lee_su_comprobante on public.payment_proofs for select to authenticated using (
  exists (select 1 from public.payments p where p.id = payment_id));

-- ---------- 6. Inventario: administrador y almacen leen; se escribe por funciones ----------
do $$
declare t text;
begin
  foreach t in array array['inventory_levels', 'stock_reservations', 'inventory_movements',
                           'stock_transfers', 'stock_transfer_items'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy operador_lee on public.%I for select to authenticated using ((select private.is_operator()))', t);
  end loop;
end $$;
create policy operador_lee on public.warehouses for select to authenticated using ((select private.is_operator()));

-- rate_limits: sin permisos ni politicas; solo el servidor.

-- ---------- 7. Archivos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('productos', 'productos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('banners', 'banners', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('comprobantes', 'comprobantes', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('entregas', 'entregas', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);
-- Comprobantes y entregas no tienen politicas: solo se abren con enlaces temporales del servidor.
create policy admin_imagenes_publicas on storage.objects for all to authenticated
  using (bucket_id in ('productos', 'banners') and (select private.is_admin()))
  with check (bucket_id in ('productos', 'banners') and (select private.is_admin()));

-- ---------- 8. Tiempo real (respeta RLS) ----------
alter publication supabase_realtime add table public.orders, public.order_status_history;
