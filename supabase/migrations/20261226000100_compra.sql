-- Compra: cotizacion completa, reserva de existencia, creacion y cancelacion de pedidos.
-- Todo corre en el servidor (service_role). El navegador nunca llama estas funciones.

alter table public.orders
  add column request_hash text,
  add column eta_min_days integer,
  add column eta_max_days integer;

-- ---------- Quien hizo el cambio, tambien cuando actua el servidor por un cliente ----------
create function private.actor() returns uuid
language sql stable set search_path = '' as $$
  select coalesce(auth.uid(), nullif(current_setting('app.actor', true), '')::uuid)
$$;
create or replace function private.log_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, to_status, changed_by)
    values (new.id, new.status, private.actor());
  elsif new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, private.actor(), nullif(current_setting('app.status_note', true), ''));
  end if;
  return null;
end $$;
create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;
  insert into public.audit_log (actor_id, action, table_name, row_id, before, after)
  values (private.actor(), lower(tg_op), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'key', v_row ->> 'code', v_row ->> 'user_id',
                   concat_ws(':', v_row ->> 'warehouse_id', v_row ->> 'variant_id', v_row ->> 'product_id')),
          v_old, v_new);
  return null;
end $$;

-- ---------- La cotizacion de precios, para un negocio dado ----------
create function private.quote(p_business uuid, p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_business uuid := p_business;
  v_min bigint := 0;
  v_subtotal bigint;
  v_wholesale bigint;
  v_kind public.price_kind := 'detalle';
  v_missing bigint := 0;
  v_lines jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'Lista de articulos no valida' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x
             where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'quantity', '') !~ '^[1-9][0-9]{0,4}$'
                or coalesce(x ->> 'variant_id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then
    raise exception 'Articulo o cantidad no valida' using errcode = '22023';
  end if;

  if v_business is not null then
    select coalesce((value #>> '{}')::bigint, 0) into v_min from public.store_settings where key = 'minimo_mayor_centavos';
    v_min := coalesce(v_min, 0);
    select sum(unit_cents * quantity), count(*) filter (where rule in ('especial', 'escala'))
      into v_subtotal, v_wholesale from private.price_lines(v_business, p_items);
    if v_wholesale > 0 then
      if v_subtotal >= v_min then
        v_kind := 'mayor';
      else -- no llega al pedido minimo: todo al detalle
        v_missing := v_min - v_subtotal;
        v_business := null;
      end if;
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('variant_id', l.variant_id, 'quantity', l.quantity,
           'unit_cents', l.unit_cents, 'rule', l.rule, 'total_cents', l.unit_cents * l.quantity) order by l.variant_id), '[]'),
         coalesce(sum(l.unit_cents * l.quantity), 0)
    into v_lines, v_subtotal from private.price_lines(v_business, p_items) l;
  return jsonb_build_object('lines', v_lines, 'subtotal_cents', v_subtotal, 'price_kind', v_kind,
                            'missing_for_wholesale_cents', v_missing);
end $$;
create or replace function public.quote_cart(p_items jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.quote(private.approved_business_id(), p_items)
$$;

-- ---------- Piezas ----------
-- Un combo pide las piezas que lo componen; un articulo simple se pide a si mismo.
create function private.components(p_items jsonb)
returns table (line_id uuid, component_id uuid, per_unit integer, qty bigint)
language sql stable set search_path = '' as $$
  select l.id, coalesce(b.component_variant_id, l.id), coalesce(b.quantity, 1), l.qty * coalesce(b.quantity, 1)
  from (select (x ->> 'variant_id')::uuid as id, sum((x ->> 'quantity')::bigint) as qty
        from jsonb_array_elements(p_items) x group by 1) l
  left join public.bundle_items b on b.bundle_variant_id = l.id
$$;
create function private.free_units(p_variant uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(i.on_hand - i.reserved), 0)::bigint from public.inventory_levels i
  join public.warehouses w on w.id = i.warehouse_id and w.is_active where i.variant_id = p_variant
$$;
-- Articulos que no alcanzan, con lo maximo que se puede pedir de cada uno.
create function private.shortages(p_items jsonb) returns jsonb
language sql stable set search_path = '' as $$
  with c as (
    select k.*, sum(k.qty) over (partition by k.component_id) as total, private.free_units(k.component_id) as libres
    from private.components(p_items) k
  )
  select coalesce(jsonb_agg(jsonb_build_object('variant_id', line_id, 'available', maximo)), '[]')
  from (select line_id, greatest(min((libres - (total - qty)) / per_unit), 0) as maximo
        from c group by line_id having bool_or(total > libres)) s
$$;
-- El sector con zona propia gana sobre la zona del municipio.
create function private.zone_for(p_municipality text, p_sector text) returns public.shipping_zones
language sql stable set search_path = '' as $$
  select z.* from public.shipping_zone_areas a join public.shipping_zones z on z.id = a.zone_id and z.is_active
  where a.municipality_code = p_municipality
    and (a.sector is null or private.normalizar(a.sector) = private.normalizar(p_sector))
  order by a.sector is null limit 1
$$;
create function private.coupon_error(c public.coupons, p_user uuid, p_phone text, p_subtotal bigint, p_kind text) returns text
language sql stable set search_path = '' as $$
  select case
    when c.id is null or not c.is_active or c.starts_at > now() or c.ends_at <= now() then 'no_existe'
    when p_kind = 'mayor' then 'mayor'
    when p_subtotal < c.min_subtotal_cents then 'minimo'
    when c.max_uses is not null and (
      select count(*) from public.coupon_redemptions r join public.orders o on o.id = r.order_id
      where r.coupon_id = c.id and o.status <> 'cancelado') >= c.max_uses then 'agotado'
    when (select count(*) from public.coupon_redemptions r join public.orders o on o.id = r.order_id
          where r.coupon_id = c.id and o.status <> 'cancelado'
            and (r.user_id = p_user or r.phone = p_phone)) >= c.max_uses_per_customer then 'usado'
  end
$$;

-- ---------- Cotizacion completa ----------
create function private.order_quote(p_user uuid, p_items jsonb, p_municipality text, p_sector text, p_coupon text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_business uuid;
  q jsonb;
  z public.shipping_zones;
  c public.coupons;
  m public.payment_methods;
  v_code text := upper(trim(coalesce(p_coupon, '')));
  v_coupon_error text;
  v_subtotal bigint;
  v_discount bigint := 0;
  v_base bigint := 0;
  v_extra bigint := 0;
  v_free boolean := false;
  v_weight bigint;
  v_itbis bigint;
  v_lines jsonb;
  v_total bigint;
  v_cod text;
begin
  select id into v_business from public.businesses where user_id = p_user and status = 'aprobado';
  q := private.quote(v_business, p_items);
  v_subtotal := (q ->> 'subtotal_cents')::bigint;

  if v_code <> '' then
    select * into c from public.coupons where code = v_code;
    v_coupon_error := private.coupon_error(c, p_user, p_phone, v_subtotal, q ->> 'price_kind');
    if v_coupon_error is null then
      v_discount := case c.type when 'porcentaje' then v_subtotal * c.value / 100
                                when 'monto' then least(c.value, v_subtotal) else 0 end;
    end if;
  end if;

  if p_municipality is not null then
    z := private.zone_for(p_municipality, p_sector);
  end if;
  if z.id is not null then
    -- El envio gratis cubre la tarifa de la zona; el recargo por peso se cobra aparte.
    v_free := coalesce(v_subtotal - v_discount >= z.free_from_cents, false)
              or (v_code <> '' and v_coupon_error is null and c.type = 'envio_gratis');
    v_base := case when v_free then 0 else z.cost_cents end;
    if z.included_weight_grams is not null then
      select coalesce(sum((l ->> 'quantity')::bigint * coalesce(v.weight_grams, 0)), 0) into v_weight
      from jsonb_array_elements(q -> 'lines') l join public.product_variants v on v.id = (l ->> 'variant_id')::uuid;
      v_extra := ceil(greatest(v_weight - z.included_weight_grams, 0) / 1000.0)::bigint * z.extra_kg_cents;
    end if;
  end if;

  -- El descuento se reparte entre las lineas sin perder centavos; el ITBIS sale de lo que queda.
  select jsonb_agg(l.x || jsonb_build_object('itbis_rate', l.tasa, 'itbis_cents', l.neto - round(l.neto / (1 + l.tasa))::bigint) order by l.n),
         sum(l.neto - round(l.neto / (1 + l.tasa))::bigint)
    into v_lines, v_itbis
  from (
    select s.x, s.n, s.tasa, s.total - (round(v_discount * s.acumulado / greatest(v_subtotal, 1)::numeric)
                                 - round(v_discount * (s.acumulado - s.total) / greatest(v_subtotal, 1)::numeric))::bigint as neto
    from (
      select x, n, p.itbis_rate as tasa, (x ->> 'total_cents')::bigint as total,
             sum((x ->> 'total_cents')::bigint) over (order by n) as acumulado
      from jsonb_array_elements(q -> 'lines') with ordinality e(x, n)
      join public.product_variants v on v.id = (x ->> 'variant_id')::uuid
      join public.products p on p.id = v.product_id) s
  ) l;
  if coalesce((select (value #>> '{}')::boolean from public.store_settings where key = 'envio_itbis'), false) then
    v_itbis := coalesce(v_itbis, 0) + (v_base + v_extra) - round((v_base + v_extra) / 1.18)::bigint; -- tasa general
  end if;
  v_total := v_subtotal - v_discount + v_base + v_extra;

  select * into m from public.payment_methods where code = 'contra_entrega' and is_active and is_configured;
  v_cod := case
    when m.code is null then 'inactivo'
    when z.id is null or not z.allows_cod then 'zona'
    when v_total > m.max_amount_cents then 'monto'
    when exists (select 1 from public.profiles where cod_blocked and (id = p_user or phone = p_phone)) then 'cuenta'
  end;

  return q || jsonb_build_object(
    'business_id', v_business, 'lines', coalesce(v_lines, '[]'), 'discount_cents', v_discount,
    'coupon', case when v_code <> '' then jsonb_build_object('id', c.id, 'code', v_code, 'type', c.type,
                'error', v_coupon_error, 'min_cents', c.min_subtotal_cents) end,
    'zone', case when z.id is not null then jsonb_build_object('id', z.id, 'method', z.method, 'min_days', z.min_days,
                'max_days', z.max_days, 'cost_cents', z.cost_cents, 'free_from_cents', z.free_from_cents,
                'is_free', v_free, 'preferred_warehouse_id', z.preferred_warehouse_id) end,
    'shipping_cents', v_base + v_extra, 'weight_extra_cents', v_extra,
    'itbis_cents', coalesce(v_itbis, 0), 'total_cents', v_total,
    'cod_error', v_cod, 'cod_max_cents', m.max_amount_cents,
    'shortages', private.shortages(coalesce(nullif(q -> 'lines', '[]'), '[]')));
end $$;
create function public.checkout_quote(p_user uuid, p_items jsonb, p_municipality text default null, p_sector text default null,
  p_coupon text default null, p_phone text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.order_quote(p_user, p_items, p_municipality, p_sector, p_coupon, p_phone)
$$;

-- ---------- Crear el pedido: todo o nada ----------
create function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key uuid := (p ->> 'key')::uuid;
  v_user uuid := (p ->> 'user_id')::uuid;
  v_items jsonb := coalesce(p -> 'items', '[]');
  v_method text := p ->> 'method';
  v_hash text := md5((p - 'key' - 'guest_token_hash' - 'expected_total')::text);
  o public.orders;
  q jsonb;
  r record;
  s record;
  v_warehouse uuid;
  v_transfer boolean := false;
  v_left bigint;
  v_take bigint;
  v_due timestamptz;
begin
  perform set_config('app.actor', coalesce(v_user::text, ''), true);
  -- Dos toques seguidos: el segundo espera y recibe el mismo pedido.
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select * into o from public.orders where idempotency_key = v_key;
  if found then
    if o.user_id is distinct from v_user or o.guest_token_hash is distinct from (p ->> 'guest_token_hash')
       or (jsonb_array_length(v_items) > 0 and o.request_hash is distinct from v_hash) then
      raise exception 'clave_usada';
    end if;
    return jsonb_build_object('id', o.id, 'number', o.number, 'created', false);
  end if;
  if jsonb_array_length(v_items) = 0 then raise exception 'carrito_vacio'; end if;
  if v_user is null and p ->> 'guest_token_hash' is null then raise exception 'falta_enlace'; end if;

  -- Orden fijo de bloqueo (cupon, luego existencia) para que dos compras no se traben entre si.
  perform 1 from public.coupons where code = upper(trim(coalesce(p ->> 'coupon', ''))) for update;
  perform 1 from public.inventory_levels
   where variant_id in (select component_id from private.components(v_items))
   order by variant_id, warehouse_id for update;

  q := private.order_quote(v_user, v_items, p ->> 'municipality', p ->> 'sector', p ->> 'coupon', p ->> 'phone');
  if jsonb_array_length(q -> 'lines') <> (select count(distinct x ->> 'variant_id') from jsonb_array_elements(v_items) x) then
    raise exception 'articulo_no_disponible';
  end if;
  if q -> 'zone' = 'null' then raise exception 'sin_cobertura'; end if;
  if jsonb_array_length(q -> 'shortages') > 0 then raise exception 'sin_existencia'; end if;
  if q #>> '{coupon,error}' is not null then raise exception 'cupon_no_valido'; end if;
  -- El monto que vio el cliente solo sirve para comparar; nunca se cobra.
  if (p ->> 'expected_total')::bigint is distinct from (q ->> 'total_cents')::bigint then raise exception 'total_cambio'; end if;

  if v_method = 'contra_entrega' then
    if q ->> 'cod_error' is not null then raise exception 'metodo_no_disponible'; end if;
  elsif v_method = 'transferencia' then
    if not exists (select 1 from public.payment_methods where code = v_method and is_active and is_configured) then
      raise exception 'metodo_no_disponible';
    end if;
    select now() + make_interval(hours => coalesce((select (value #>> '{}')::integer from public.store_settings
                                                    where key = 'horas_para_transferir'), 24)) into v_due;
  else
    raise exception 'metodo_no_disponible'; -- la tarjeta se habilita al conectar Azul o CardNET
  end if;

  -- Almacen: el preferido de la zona si tiene todo; si no, otro que lo tenga; si ninguno, el principal con traslado.
  select w.id into v_warehouse from public.warehouses w
  where w.is_active and not exists (
    select 1 from (select component_id, sum(qty) as qty from private.components(v_items) group by 1) n
    left join public.inventory_levels i on i.variant_id = n.component_id and i.warehouse_id = w.id
    where coalesce(i.on_hand - i.reserved, 0) < n.qty)
  order by coalesce(w.id = (q #>> '{zone,preferred_warehouse_id}')::uuid, false) desc, w.is_primary desc, w.name limit 1;
  if v_warehouse is null then
    select id into v_warehouse from public.warehouses where is_active order by is_primary desc, name limit 1;
    v_transfer := true;
  end if;

  insert into public.orders (idempotency_key, request_hash, user_id, business_id, guest_token_hash, price_kind, status,
    contact_name, contact_phone, province_code, municipality_code, sector, street, house_number, reference, latitude, longitude,
    zone_id, shipping_method, eta_min_days, eta_max_days, warehouse_id, needs_transfer,
    subtotal_cents, discount_cents, shipping_cents, itbis_cents, total_cents, payment_due_at,
    fiscal_requested, fiscal_tax_id, fiscal_name)
  select v_key, v_hash, v_user, (q ->> 'business_id')::uuid, p ->> 'guest_token_hash', (q ->> 'price_kind')::public.price_kind,
    case when v_method = 'transferencia' then 'pago_pendiente' else 'recibido' end::public.order_status,
    p ->> 'name', p ->> 'phone', mu.province_code, mu.code, p ->> 'sector', p ->> 'street', p ->> 'house_number', p ->> 'reference',
    (p ->> 'latitude')::numeric, (p ->> 'longitude')::numeric,
    (q #>> '{zone,id}')::uuid, (q #>> '{zone,method}')::public.shipping_method, (q #>> '{zone,min_days}')::integer, (q #>> '{zone,max_days}')::integer,
    v_warehouse, v_transfer,
    (q ->> 'subtotal_cents')::bigint, (q ->> 'discount_cents')::bigint, (q ->> 'shipping_cents')::bigint,
    (q ->> 'itbis_cents')::bigint, (q ->> 'total_cents')::bigint, v_due,
    p ->> 'fiscal_requested', p ->> 'fiscal_tax_id', p ->> 'fiscal_name'
  from public.municipalities mu where mu.code = p ->> 'municipality'
  returning * into o;

  -- Copia fija de nombre, precio, ITBIS y costo.
  insert into public.order_items (order_id, variant_id, product_name, variant_name, sku, quantity, unit_price_cents, price_rule, itbis_rate, itbis_cents, line_total_cents)
  select o.id, v.id, pr.name, v.name, v.sku, (l ->> 'quantity')::integer, (l ->> 'unit_cents')::bigint, (l ->> 'rule')::public.price_rule,
         (l ->> 'itbis_rate')::numeric, (l ->> 'itbis_cents')::bigint, (l ->> 'total_cents')::bigint
  from jsonb_array_elements(q -> 'lines') l
  join public.product_variants v on v.id = (l ->> 'variant_id')::uuid join public.products pr on pr.id = v.product_id;
  insert into public.order_item_costs (order_item_id, unit_cost_cents)
  select i.id, x.costo from public.order_items i cross join lateral (
    select coalesce((select c.cost_cents::bigint from public.variant_costs c where c.variant_id = i.variant_id),
                    (select sum(c.cost_cents * b.quantity)::bigint from public.bundle_items b
                     join public.variant_costs c on c.variant_id = b.component_variant_id where b.bundle_variant_id = i.variant_id)) as costo) x
  where i.order_id = o.id and x.costo is not null;

  for r in select i.id as item_id, k.component_id, k.qty from private.components(v_items) k
           join public.order_items i on i.order_id = o.id and i.variant_id = k.line_id order by k.component_id loop
    v_left := r.qty;
    for s in select i.warehouse_id, i.on_hand - i.reserved as libres from public.inventory_levels i
             join public.warehouses w on w.id = i.warehouse_id and w.is_active
             where i.variant_id = r.component_id and i.on_hand > i.reserved
             order by i.warehouse_id = v_warehouse desc, i.on_hand - i.reserved desc loop
      v_take := least(s.libres, v_left);
      update public.inventory_levels set reserved = reserved + v_take
       where warehouse_id = s.warehouse_id and variant_id = r.component_id;
      insert into public.stock_reservations (order_id, order_item_id, warehouse_id, variant_id, quantity, expires_at)
      values (o.id, r.item_id, s.warehouse_id, r.component_id, v_take, v_due);
      v_left := v_left - v_take;
      exit when v_left = 0;
    end loop;
    if v_left > 0 then raise exception 'sin_existencia'; end if;
  end loop;

  if v_transfer then -- queda pendiente en el panel: traer al almacen asignado lo que esta en el otro
    with t as (
      insert into public.stock_transfers (from_warehouse_id, to_warehouse_id, order_id)
      select distinct warehouse_id, v_warehouse, o.id from public.stock_reservations
      where order_id = o.id and warehouse_id <> v_warehouse returning id, from_warehouse_id)
    insert into public.stock_transfer_items (transfer_id, variant_id, quantity)
    select t.id, x.variant_id, sum(x.quantity) from t join public.stock_reservations x
      on x.order_id = o.id and x.warehouse_id = t.from_warehouse_id group by 1, 2;
  end if;

  insert into public.payments (order_id, method_code, amount_cents) values (o.id, v_method, o.total_cents);
  if q #>> '{coupon,id}' is not null then
    insert into public.coupon_redemptions (coupon_id, order_id, user_id, phone)
    values ((q #>> '{coupon,id}')::uuid, o.id, v_user, o.contact_phone);
  end if;
  if o.fiscal_requested is not null then -- solo la solicitud; no se emite nada
    insert into public.fiscal_documents (order_id, requested_type) values (o.id, o.fiscal_requested);
  end if;
  delete from public.cart_items i using public.carts c where c.id = i.cart_id and c.user_id = v_user;
  return jsonb_build_object('id', o.id, 'number', o.number, 'created', true);
end $$;

-- ---------- La existencia sigue al estado, sin importar quien lo cambie ----------
create function private.stock_follows_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = old.status or new.status not in ('cancelado', 'despachado') then return null; end if;
  perform 1 from public.inventory_levels i
   where exists (select 1 from public.stock_reservations r where r.order_id = new.id and r.status = 'activa'
                 and r.variant_id = i.variant_id and r.warehouse_id = i.warehouse_id)
   order by i.variant_id, i.warehouse_id for update;
  update public.inventory_levels i
     set reserved = i.reserved - r.qty, on_hand = i.on_hand - case when new.status = 'despachado' then r.qty else 0 end
    from (select warehouse_id, variant_id, sum(quantity)::integer as qty from public.stock_reservations
          where order_id = new.id and status = 'activa' group by 1, 2) r
   where i.warehouse_id = r.warehouse_id and i.variant_id = r.variant_id;
  if new.status = 'despachado' then
    insert into public.inventory_movements (warehouse_id, variant_id, type, quantity, order_id, created_by)
    select warehouse_id, variant_id, 'despacho', -sum(quantity), new.id, private.actor() from public.stock_reservations
    where order_id = new.id and status = 'activa' group by 1, 2;
  else
    update public.stock_transfers set status = 'cancelado' where order_id = new.id and status = 'pendiente';
  end if;
  update public.stock_reservations
     set status = case when new.status = 'despachado' then 'consumida' else 'liberada' end::public.reservation_status
   where order_id = new.id and status = 'activa';
  return null;
end $$;
create trigger orders_stock after update of status on public.orders
  for each row execute function private.stock_follows_status();

-- El cliente cancela antes de que se confirme y mientras no haya un pago en camino.
create function public.cancel_order(p_order uuid, p_user uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform set_config('app.actor', coalesce(p_user::text, ''), true);
  select * into o from public.orders where id = p_order for update;
  if o.id is null or o.status not in ('pago_pendiente', 'recibido')
     or exists (select 1 from public.payments where order_id = p_order and status in ('en_revision', 'aprobado')) then
    raise exception 'no_se_puede_cancelar';
  end if;
  perform set_config('app.status_note', 'Cancelado por el cliente', true);
  update public.orders set status = 'cancelado' where id = p_order;
  perform set_config('app.status_note', '', true);
end $$;

create function public.submit_payment_proof(p_order uuid, p_path text, p_user uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_payment uuid; v_status public.order_status;
begin
  perform set_config('app.actor', coalesce(p_user::text, ''), true);
  select status into v_status from public.orders where id = p_order for update;
  select id into v_payment from public.payments where order_id = p_order and method_code = 'transferencia'
    and status in ('pendiente', 'en_revision', 'rechazado') order by created_at desc limit 1;
  if v_status is distinct from 'pago_pendiente' or v_payment is null or p_path not like p_order::text || '/%' then
    raise exception 'no_recibe_comprobante';
  end if;
  if (select count(*) from public.payment_proofs where payment_id = v_payment) >= 5 then raise exception 'demasiados_comprobantes'; end if;
  insert into public.payment_proofs (payment_id, storage_path) values (v_payment, p_path);
  update public.payments set status = 'en_revision' where id = v_payment;
end $$;

-- ---------- Transferencias que no llegan a tiempo ----------
create function public.expire_unpaid_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_total integer := 0;
begin
  perform set_config('app.status_note', 'No recibimos la transferencia a tiempo', true);
  for v_id in select o.id from public.orders o
              where o.status = 'pago_pendiente' and o.payment_due_at < now()
                and not exists (select 1 from public.payments y where y.order_id = o.id and y.status in ('en_revision', 'aprobado'))
              order by o.id for update of o skip locked loop
    -- Se vuelve a mirar con el pedido bloqueado: el comprobante pudo llegar en ese instante.
    if not exists (select 1 from public.payments where order_id = v_id and status in ('en_revision', 'aprobado')) then
      update public.orders set status = 'cancelado' where id = v_id;
      v_total := v_total + 1;
    end if;
  end loop;
  perform set_config('app.status_note', '', true);
  return v_total;
end $$;
create extension if not exists pg_cron;
select cron.schedule('surtidom-vencer-transferencias', '*/5 * * * *', 'select public.expire_unpaid_orders()');

revoke execute on function public.checkout_quote(uuid, jsonb, text, text, text, text), public.create_order(jsonb),
  public.cancel_order(uuid, uuid), public.submit_payment_proof(uuid, text, uuid), public.expire_unpaid_orders()
  from public, anon, authenticated;
grant execute on function public.checkout_quote(uuid, jsonb, text, text, text, text), public.create_order(jsonb),
  public.cancel_order(uuid, uuid), public.submit_payment_proof(uuid, text, uuid), public.expire_unpaid_orders()
  to service_role;
revoke execute on all functions in schema private from public;
