-- La tienda cobra el envio con la tarifa de Juyendo. El servidor la consulta y la pasa a la cotizacion; el navegador nunca la envia.
alter type public.shipping_method add value if not exists 'juyendo';

-- Medidas de cada articulo listo para enviar. Sin ellas se usa el paquete por defecto de la configuracion.
alter table public.product_variants
  add column length_cm numeric(6,1) check (length_cm > 0 and length_cm <= 300),
  add column width_cm numeric(6,1) check (width_cm > 0 and width_cm <= 300),
  add column height_cm numeric(6,1) check (height_cm > 0 and height_cm <= 300);

-- Datos que Juyendo exige de quien recibe, guardados para la proxima compra.
alter table public.addresses
  add column recipient_document text check (recipient_document ~ '^([0-9]{11}|[A-Z0-9]{5,20})$'),
  add column postal_code text check (postal_code ~ '^[0-9]{5}$');
-- Cotizacion que vio el cliente: paquete estimado y desglose. Sirve para revisar el envio antes de aceptarlo.
alter table public.orders add column carrier_quote jsonb;
-- La cedula va aparte: el pedido lo leen almacen y repartidor; esto, solo un administrador.
create table public.order_recipients (
  order_id uuid primary key references public.orders on delete cascade,
  document text not null check (document ~ '^([0-9]{11}|[A-Z0-9]{5,20})$'),
  postal_code text check (postal_code ~ '^[0-9]{5}$')
);
alter table public.order_recipients enable row level security;
revoke all on public.order_recipients from anon, authenticated;
grant select on public.order_recipients to authenticated;
grant all on public.order_recipients to service_role;
create policy order_recipients_admin on public.order_recipients for select to authenticated using ((select private.is_admin()));

insert into public.store_settings (key, value, label, is_public) values
  ('juyendo_tienda', '{"activo":false}', 'Envío de la tienda con la tarifa de Juyendo', true) on conflict (key) do nothing;

-- Cambia solo las partes indicadas de una funcion y falla si alguna ya no esta.
create function pg_temp.cambiar(p_def text, variadic p_pares text[]) returns text language plpgsql as $$
begin
  for i in 1..array_length(p_pares, 1) by 2 loop
    if position(p_pares[i] in p_def) = 0 then raise exception 'La funcion cambio: revisar esta migracion. Falta: %', p_pares[i]; end if;
    p_def := replace(p_def, p_pares[i], p_pares[i + 1]);
  end loop;
  return p_def;
end $$;

-- p_carrier: tarifa ya consultada por el servidor {cents, min_days, max_days, free_from_cents}. Ocupa el lugar de la zona.
do $$ begin
  execute pg_temp.cambiar(pg_get_functiondef('private.order_quote(uuid,jsonb,text,text,text,text)'::regprocedure),
    'p_phone text)', 'p_phone text, p_carrier jsonb)',
    'if p_municipality is not null then', 'if p_municipality is not null and p_carrier is not null then
    z.method := ''juyendo''; z.cost_cents := (p_carrier ->> ''cents'')::bigint; z.free_from_cents := (p_carrier ->> ''free_from_cents'')::bigint;
    z.min_days := (p_carrier ->> ''min_days'')::integer; z.max_days := (p_carrier ->> ''max_days'')::integer; z.allows_cod := false;
    -- Sale de donde Juyendo puede recoger.
    select w.id into z.preferred_warehouse_id from public.juyendo_pickups j join public.warehouses w on w.id = j.warehouse_id and w.is_active order by w.is_primary desc, w.name limit 1;
  elsif p_municipality is not null then',
    'z.id is not null', 'z.method is not null');
end $$;
drop function public.checkout_quote(jsonb, uuid, text, text, text, text);
drop function private.order_quote(uuid, jsonb, text, text, text, text);
create function public.checkout_quote(p_items jsonb, p_user uuid default null, p_municipality text default null,
  p_sector text default null, p_coupon text default null, p_phone text default null, p_carrier jsonb default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.order_quote(p_user, p_items, p_municipality, p_sector, p_coupon, p_phone, p_carrier)
$$;
do $$ begin
  execute pg_temp.cambiar(pg_get_functiondef('public.create_order(jsonb)'::regprocedure),
    $a$- 'expected_total')$a$, $b$- 'expected_total' - 'carrier' - 'recipient_document')$b$,
    $a$p ->> 'coupon', p ->> 'phone')$a$, $b$p ->> 'coupon', p ->> 'phone', nullif(p -> 'carrier', 'null'))$b$,
    $a$insert into public.payments (order_id, method_code, amount_cents) values (o.id, v_method, o.total_cents);$a$,
    $b$insert into public.payments (order_id, method_code, amount_cents) values (o.id, v_method, o.total_cents);
  if nullif(p -> 'carrier', 'null') is not null then
    update public.orders set carrier_quote = p #> '{carrier,detail}' where id = o.id;
  end if;
  if p ->> 'recipient_document' is not null then
    insert into public.order_recipients (order_id, document, postal_code) values (o.id, p ->> 'recipient_document', p ->> 'postal_code');
  end if;$b$);
  execute pg_temp.cambiar(pg_get_functiondef('public.save_product(jsonb)'::regprocedure),
    $a$weight_grams = (x ->> 'weight_grams')::integer,$a$, $b$weight_grams = (x ->> 'weight_grams')::integer,
      length_cm = case when x ? 'length_cm' then (x ->> 'length_cm')::numeric else length_cm end,
      width_cm = case when x ? 'width_cm' then (x ->> 'width_cm')::numeric else width_cm end,
      height_cm = case when x ? 'height_cm' then (x ->> 'height_cm')::numeric else height_cm end,$b$);
  execute pg_temp.cambiar(pg_get_functiondef('private.order_accounts(timestamptz,timestamptz)'::regprocedure),
    $a$coalesce(z.name, 'Zona eliminada')$a$, $b$coalesce(z.name, case when o.shipping_method::text = 'juyendo' then 'Juyendo' else 'Zona eliminada' end)$b$);
  -- El envio con Juyendo lo acepta un administrador: nadie mas lo despacha por otra via.
  execute pg_temp.cambiar(pg_get_functiondef('private.juyendo_guard()'::regprocedure),
    '  return new;', $b$  if new.status = 'despachado' and old.status <> 'despachado' and new.shipping_method = 'juyendo'
     and (select auth.uid()) is not null and not private.is_admin()
     and not exists (select 1 from public.juyendo_shipments where order_id = new.id and state = 'confirmado') then
    raise exception 'juyendo_falta_aceptar';
  end if;
  return new;$b$);
end $$;

revoke execute on function private.order_quote(uuid, jsonb, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.checkout_quote(jsonb, uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.checkout_quote(jsonb, uuid, text, text, text, text, jsonb) to service_role;
