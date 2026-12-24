-- Operacion: estados, pagos, asignacion, traslados, existencia, entregas y devoluciones.
-- Cada funcion comprueba el rol adentro: se llaman con la sesion de quien trabaja y queda su nombre en el registro.

alter table public.shipments add column customer_rejected boolean not null default false;

create function private.require_admin() returns void language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
end $$;
create function private.require_operator() returns void language plpgsql stable set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'No autorizado' using errcode = '42501'; end if;
end $$;
-- El encargado con almacen asignado solo mueve el suyo.
create function private.require_warehouse(p_warehouse uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_operator();
  if not private.is_admin() and exists (select 1 from public.staff_members where user_id = auth.uid()
      and warehouse_id is not null and warehouse_id is distinct from p_warehouse) then
    raise exception 'otro_almacen' using errcode = '42501';
  end if;
end $$;
create function private.is_courier_of(o public.orders) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(o.courier_id = auth.uid() and private.staff_role() in ('repartidor', 'admin'), false)
$$;
create function private.lock_order(p_order uuid) returns public.orders language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'pedido_no_encontrado'; end if;
  return o;
end $$;
-- Cambia el estado con su nota. La nota la ve el cliente en su historial.
create function private.move_order(p_order uuid, p_status public.order_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.status_note', coalesce(trim(p_note), ''), true);
  update public.orders set status = p_status where id = p_order;
  perform set_config('app.status_note', '', true);
end $$;

-- ---------- Estado del pedido ----------
create function public.set_order_status(p_order uuid, p_status public.order_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  o := private.lock_order(p_order);
  if not (private.is_operator() or (private.is_courier_of(o) and p_status = 'en_camino')) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_status in ('entregado', 'intento_fallido') then raise exception 'usa_entrega'; end if;
  if p_status = 'confirmado' and o.status = 'pago_pendiente' then raise exception 'falta_pago'; end if;
  if p_status in ('cancelado', 'devuelto') and char_length(trim(coalesce(p_note, ''))) < 3 then raise exception 'falta_motivo'; end if;
  if p_status = 'cancelado' then
    if exists (select 1 from public.payments where order_id = p_order and status = 'en_revision') then raise exception 'revisa_pago'; end if;
    if exists (select 1 from public.payments where order_id = p_order and status = 'aprobado') then perform private.require_admin(); end if;
  end if;
  perform private.move_order(p_order, p_status, p_note);
  if p_status = 'devuelto' then -- nada entra a existencia hasta que se revise cada articulo
    insert into public.returns (order_id, order_item_id, quantity, reason)
    select p_order, i.id, i.quantity - x.ya, trim(p_note) from public.order_items i
    cross join lateral (select coalesce(sum(r.quantity), 0)::integer as ya from public.returns r where r.order_item_id = i.id and r.status <> 'rechazada') x
    where i.order_id = p_order and i.quantity > x.ya;
  end if;
end $$;

-- ---------- Pagos ----------
create function public.review_payment(p_payment uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order uuid; o public.orders; y public.payments;
begin
  perform private.require_admin();
  select order_id into v_order from public.payments where id = p_payment;
  o := private.lock_order(v_order);
  select * into y from public.payments where id = p_payment for update;
  if o.status <> 'pago_pendiente' or y.method_code <> 'transferencia' or y.status not in ('pendiente', 'en_revision', 'rechazado') then
    raise exception 'pago_ya_revisado';
  end if;
  if p_approve then
    update public.payments set status = 'aprobado', approved_by = auth.uid(), approved_at = now() where id = p_payment;
    update public.payment_proofs set status = 'aprobado' where payment_id = p_payment and status = 'en_revision';
    perform private.move_order(o.id, 'confirmado', p_note);
  else
    if y.status <> 'en_revision' then raise exception 'pago_ya_revisado'; end if;
    if char_length(trim(coalesce(p_note, ''))) < 3 then raise exception 'falta_motivo'; end if;
    update public.payment_proofs set status = 'rechazado', rejection_reason = trim(p_note) where payment_id = p_payment and status = 'en_revision';
    update public.payments set status = 'rechazado' where id = p_payment;
    -- Tiempo para corregirlo: si no, venceria al instante.
    update public.orders set payment_due_at = greatest(payment_due_at, now() + make_interval(hours =>
      coalesce((select (value #>> '{}')::integer from public.store_settings where key = 'horas_para_transferir'), 24))) where id = o.id;
  end if;
end $$;
-- Solo registra que el dinero ya se devolvio por fuera; no mueve dinero.
create function public.mark_refunded(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.payments y set status = 'reembolsado' from public.orders o
   where y.id = p_payment and o.id = y.order_id and y.status = 'aprobado' and o.status in ('cancelado', 'devuelto');
  if not found then raise exception 'no_se_puede_reembolsar'; end if;
end $$;

-- ---------- Repartidor, almacen y guia ----------
create function public.assign_courier(p_order uuid, p_courier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform private.require_operator();
  o := private.lock_order(p_order);
  if o.status in ('entregado', 'cancelado', 'devuelto') then raise exception 'pedido_cerrado'; end if;
  if p_courier is not null and not exists (select 1 from public.staff_members where user_id = p_courier and is_active and role in ('repartidor', 'admin')) then
    raise exception 'repartidor_no_valido';
  end if;
  update public.orders set courier_id = p_courier where id = p_order;
end $$;

create function public.change_warehouse(p_order uuid, p_warehouse uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform private.require_operator();
  o := private.lock_order(p_order);
  if o.status not in ('pago_pendiente', 'recibido', 'confirmado', 'preparando') then raise exception 'pedido_cerrado'; end if;
  if not exists (select 1 from public.warehouses where id = p_warehouse and is_active) then raise exception 'almacen_no_valido'; end if;
  if exists (select 1 from public.stock_transfers where order_id = p_order and status = 'en_transito') then raise exception 'traslado_en_camino'; end if;
  perform 1 from public.inventory_levels where variant_id in (select variant_id from public.stock_reservations where order_id = p_order and status = 'activa')
   order by variant_id, warehouse_id for update;
  -- Suelta lo reservado y lo aparta completo en el almacen nuevo.
  update public.inventory_levels i set reserved = i.reserved - r.qty
    from (select warehouse_id, variant_id, sum(quantity)::integer as qty from public.stock_reservations where order_id = p_order and status = 'activa' group by 1, 2) r
   where i.warehouse_id = r.warehouse_id and i.variant_id = r.variant_id;
  if exists (select 1 from (select variant_id, sum(quantity) as qty from public.stock_reservations where order_id = p_order and status = 'activa' group by 1) n
             left join public.inventory_levels i on i.variant_id = n.variant_id and i.warehouse_id = p_warehouse
             where coalesce(i.on_hand - i.reserved, 0) < n.qty) then
    raise exception 'almacen_incompleto';
  end if;
  update public.inventory_levels i set reserved = i.reserved + r.qty
    from (select variant_id, sum(quantity)::integer as qty from public.stock_reservations where order_id = p_order and status = 'activa' group by 1) r
   where i.warehouse_id = p_warehouse and i.variant_id = r.variant_id;
  update public.stock_reservations set warehouse_id = p_warehouse where order_id = p_order and status = 'activa';
  update public.stock_transfers set status = 'cancelado' where order_id = p_order and status = 'pendiente';
  update public.orders set warehouse_id = p_warehouse, needs_transfer = false where id = p_order;
end $$;

create function public.save_shipment(p_order uuid, p_carrier text, p_number text, p_url text, p_cost_cents bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_operator();
  perform private.lock_order(p_order);
  insert into public.shipments (order_id, carrier_name, tracking_number, tracking_url)
  values (p_order, nullif(trim(p_carrier), ''), nullif(trim(p_number), ''), nullif(trim(p_url), ''))
  on conflict (order_id) do update set carrier_name = excluded.carrier_name, tracking_number = excluded.tracking_number, tracking_url = excluded.tracking_url
  returning id into v_id;
  if p_cost_cents is not null then -- lo que se paga por el envio es un costo: solo administrador
    perform private.require_admin();
    insert into public.shipment_costs values (v_id, p_cost_cents) on conflict (shipment_id) do update set cost_cents = excluded.cost_cents;
  end if;
end $$;

-- ---------- Entrega ----------
create function public.deliver_order(p_order uuid, p_received_by text, p_photo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  o := private.lock_order(p_order);
  if not (private.is_operator() or private.is_courier_of(o)) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_received_by, ''))) < 2 then raise exception 'falta_quien_recibe'; end if;
  if p_photo is null and not private.is_operator() then raise exception 'falta_foto'; end if;
  if p_photo is not null and (p_photo not like p_order::text || '/%'
      or not exists (select 1 from storage.objects where bucket_id = 'entregas' and name = p_photo)) then raise exception 'falta_foto'; end if;
  insert into public.shipments (order_id, received_by, proof_path) values (p_order, left(trim(p_received_by), 120), p_photo)
  on conflict (order_id) do update set received_by = excluded.received_by, proof_path = coalesce(excluded.proof_path, public.shipments.proof_path);
  perform private.move_order(p_order, 'entregado', null);
  update public.payments set status = 'aprobado', approved_by = auth.uid(), approved_at = now()
   where order_id = p_order and method_code = 'contra_entrega' and status = 'pendiente';
end $$;
create function public.fail_delivery(p_order uuid, p_reason text, p_rejected boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  o := private.lock_order(p_order);
  if not (private.is_operator() or private.is_courier_of(o)) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'falta_motivo'; end if;
  if p_rejected and not exists (select 1 from public.shipments where order_id = p_order and customer_rejected) then
    update public.profiles set rejected_deliveries = rejected_deliveries + 1, cod_blocked = true where id = o.user_id;
  end if;
  insert into public.shipments (order_id, failure_reason, customer_rejected) values (p_order, left(trim(p_reason), 300), p_rejected)
  on conflict (order_id) do update set failure_reason = excluded.failure_reason, customer_rejected = public.shipments.customer_rejected or excluded.customer_rejected;
  perform private.move_order(p_order, 'intento_fallido', p_reason);
end $$;
-- Un invitado no tiene perfil: el rechazo se busca por su telefono.
create function private.cod_blocked(p_user uuid, p_phone text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where cod_blocked and (id = p_user or phone = p_phone))
    or exists (select 1 from public.orders o join public.shipments s on s.order_id = o.id
               where s.customer_rejected and o.user_id is null and o.contact_phone = p_phone)
$$;
create function public.set_cod_blocked(p_blocked boolean, p_user uuid default null, p_phone text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.profiles set cod_blocked = p_blocked where id = p_user;
  if not p_blocked and p_phone is not null then
    update public.shipments s set customer_rejected = false from public.orders o
     where o.id = s.order_id and o.user_id is null and o.contact_phone = p_phone and s.customer_rejected;
  end if;
end $$;
-- La cotizacion pasa a usar cod_blocked. Se cambia solo esa condicion y se comprueba que exista.
do $$
declare v_def text := pg_get_functiondef('private.order_quote(uuid,jsonb,text,text,text,text)'::regprocedure);
        v_old text := 'exists (select 1 from public.profiles where cod_blocked and (id = p_user or phone = p_phone))';
begin
  if position(v_old in v_def) = 0 then raise exception 'order_quote cambio: revisar esta migracion'; end if;
  execute replace(v_def, v_old, 'private.cod_blocked(p_user, p_phone)');
end $$;

-- ---------- Existencia ----------
create function private.require_simple(p_variant uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id where v.id = p_variant and p.type = 'combo') then
    raise exception 'combo_sin_existencia'; -- la de un combo sale de sus piezas
  end if;
end $$;
create function public.adjust_stock(p_warehouse uuid, p_variant uuid, p_type public.movement_type, p_quantity integer, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_warehouse(p_warehouse);
  perform private.require_simple(p_variant);
  if p_type not in ('entrada', 'ajuste') or coalesce(p_quantity, 0) = 0 or (p_type = 'entrada' and p_quantity < 0) then raise exception 'cantidad_no_valida'; end if;
  if p_type = 'ajuste' and char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'falta_motivo'; end if;
  insert into public.inventory_levels (warehouse_id, variant_id) values (p_warehouse, p_variant) on conflict do nothing;
  update public.inventory_levels set on_hand = on_hand + p_quantity
   where warehouse_id = p_warehouse and variant_id = p_variant and on_hand + p_quantity >= reserved;
  if not found then raise exception 'existencia_insuficiente'; end if;
  insert into public.inventory_movements (warehouse_id, variant_id, type, quantity, reason, created_by)
  values (p_warehouse, p_variant, p_type, p_quantity, nullif(trim(p_reason), ''), auth.uid());
end $$;
create function public.set_min_stock(p_warehouse uuid, p_variant uuid, p_min integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_warehouse(p_warehouse);
  perform private.require_simple(p_variant);
  insert into public.inventory_levels (warehouse_id, variant_id, min_stock) values (p_warehouse, p_variant, p_min)
  on conflict (warehouse_id, variant_id) do update set min_stock = excluded.min_stock;
end $$;

-- Un traslado aparta las unidades en el origen. La existencia cambia de almacen al recibirlo.
create function public.create_transfer(p_from uuid, p_to uuid, p_items jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; r record;
begin
  perform private.require_warehouse(p_from);
  if p_from = p_to or not exists (select 1 from public.warehouses where id = p_to and is_active) then raise exception 'almacen_no_valido'; end if;
  insert into public.stock_transfers (from_warehouse_id, to_warehouse_id, created_by) values (p_from, p_to, auth.uid()) returning id into v_id;
  for r in select (x ->> 'variant_id')::uuid as variant_id, sum((x ->> 'quantity')::integer)::integer as qty from jsonb_array_elements(p_items) x group by 1 order by 1 loop
    if r.qty is null or r.qty < 1 then raise exception 'cantidad_no_valida'; end if;
    update public.inventory_levels set reserved = reserved + r.qty where warehouse_id = p_from and variant_id = r.variant_id and on_hand - reserved >= r.qty;
    if not found then raise exception 'existencia_insuficiente'; end if;
    insert into public.stock_transfer_items values (v_id, r.variant_id, r.qty);
  end loop;
  if not exists (select 1 from public.stock_transfer_items where transfer_id = v_id) then raise exception 'cantidad_no_valida'; end if;
  return v_id;
end $$;
create function public.advance_transfer(p_transfer uuid, p_status public.transfer_status) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.stock_transfers;
begin
  perform private.require_operator();
  -- Mismo orden de bloqueo que en los pedidos: pedido, traslado, existencia.
  perform 1 from public.orders where id = (select order_id from public.stock_transfers where id = p_transfer) for update;
  select * into t from public.stock_transfers where id = p_transfer for update;
  if t.id is null or t.status not in ('pendiente', 'en_transito') then raise exception 'traslado_cerrado'; end if;
  perform private.require_warehouse(case when p_status = 'recibido' then t.to_warehouse_id else t.from_warehouse_id end);
  if p_status = 'en_transito' and t.status = 'pendiente' then
    update public.stock_transfers set status = p_status where id = p_transfer;
    return;
  end if;
  if p_status = 'cancelado' and t.order_id is not null then raise exception 'traslado_de_pedido'; end if;
  if p_status not in ('recibido', 'cancelado') then raise exception 'traslado_cerrado'; end if;

  insert into public.inventory_levels (warehouse_id, variant_id)
    select t.to_warehouse_id, variant_id from public.stock_transfer_items where transfer_id = p_transfer on conflict do nothing;
  perform 1 from public.inventory_levels where variant_id in (select variant_id from public.stock_transfer_items where transfer_id = p_transfer)
   order by variant_id, warehouse_id for update;
  update public.inventory_levels i set reserved = i.reserved - x.quantity, on_hand = i.on_hand - case when p_status = 'recibido' then x.quantity else 0 end
    from public.stock_transfer_items x where x.transfer_id = p_transfer and i.variant_id = x.variant_id and i.warehouse_id = t.from_warehouse_id;
  if p_status = 'recibido' then
    update public.inventory_levels i set on_hand = i.on_hand + x.quantity, reserved = i.reserved + case when t.order_id is null then 0 else x.quantity end
      from public.stock_transfer_items x where x.transfer_id = p_transfer and i.variant_id = x.variant_id and i.warehouse_id = t.to_warehouse_id;
    insert into public.inventory_movements (warehouse_id, variant_id, type, quantity, transfer_id, order_id, created_by)
      select w.id, x.variant_id, 'traslado', x.quantity * w.signo, p_transfer, t.order_id, auth.uid() from public.stock_transfer_items x
      cross join (values (t.from_warehouse_id, -1), (t.to_warehouse_id, 1)) w(id, signo) where x.transfer_id = p_transfer;
  end if;
  update public.stock_transfers set status = p_status, received_at = case when p_status = 'recibido' then now() end where id = p_transfer;
  if p_status = 'recibido' and t.order_id is not null then
    update public.stock_reservations set warehouse_id = t.to_warehouse_id where order_id = t.order_id and warehouse_id = t.from_warehouse_id and status = 'activa';
    update public.orders set needs_transfer = exists (select 1 from public.stock_transfers where order_id = t.order_id and status in ('pendiente', 'en_transito')) where id = t.order_id;
  end if;
end $$;
-- Al cancelar un pedido tambien se cierra el traslado que iba en camino: la mercancia vuelve al origen.
create function private.close_order_transfers() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelado' and old.status <> 'cancelado' then
    update public.stock_transfers set status = 'cancelado' where order_id = new.id and status in ('pendiente', 'en_transito');
  end if;
  return null;
end $$;
create trigger orders_transfers after update of status on public.orders for each row execute function private.close_order_transfers();

-- ---------- Devoluciones: entran a existencia solo si el administrador confirma que estan buenas ----------
create function public.create_return(p_item uuid, p_quantity integer, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order uuid; v_max integer; o public.orders;
begin
  perform private.require_operator();
  select order_id into v_order from public.order_items where id = p_item;
  o := private.lock_order(v_order);
  if o.status <> 'entregado' then raise exception 'pedido_no_entregado'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'falta_motivo'; end if;
  select i.quantity - coalesce((select sum(quantity) from public.returns where order_item_id = p_item and status <> 'rechazada'), 0) into v_max
    from public.order_items i where i.id = p_item;
  if coalesce(p_quantity, 0) not between 1 and v_max then raise exception 'cantidad_no_valida'; end if;
  insert into public.returns (order_id, order_item_id, quantity, reason) values (v_order, p_item, p_quantity, trim(p_reason));
end $$;
create function public.review_return(p_return uuid, p_status public.return_status, p_warehouse uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.returns; v_variant uuid;
begin
  perform private.require_operator();
  select * into r from public.returns where id = p_return for update;
  if r.id is null or not ((r.status = 'solicitada' and p_status in ('recibida', 'rechazada')) or (r.status = 'recibida' and p_status in ('apta', 'no_apta'))) then
    raise exception 'devolucion_cerrada';
  end if;
  if p_status in ('apta', 'no_apta') then perform private.require_admin(); end if;
  if p_status = 'apta' then
    if not exists (select 1 from public.warehouses where id = p_warehouse and is_active) then raise exception 'almacen_no_valido'; end if;
    select variant_id into v_variant from public.order_items where id = r.order_item_id;
    if v_variant is null then raise exception 'articulo_borrado'; end if;
    insert into public.inventory_levels (warehouse_id, variant_id, on_hand)
      select p_warehouse, component_id, qty from private.components(jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'quantity', r.quantity))) order by component_id
      on conflict (warehouse_id, variant_id) do update set on_hand = public.inventory_levels.on_hand + excluded.on_hand;
    insert into public.inventory_movements (warehouse_id, variant_id, type, quantity, reason, order_id, created_by)
      select p_warehouse, component_id, 'devolucion', qty, r.reason, r.order_id, auth.uid()
      from private.components(jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'quantity', r.quantity)));
  end if;
  update public.returns set status = p_status, restocked_by = case when p_status = 'apta' then auth.uid() end,
    restocked_at = case when p_status = 'apta' then now() end where id = p_return;
end $$;

-- ---------- Consultas del panel ----------
create function public.inventory_search(p_text text default null, p_low boolean default false, p_limit integer default 50, p_offset integer default 0)
returns table (variant_id uuid, sku text, barcode text, product text, variant text, is_example boolean, levels jsonb, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_operator();
  return query
  select v.id, v.sku, v.barcode, p.name, v.name, p.is_example,
    coalesce((select jsonb_object_agg(i.warehouse_id, jsonb_build_object('on_hand', i.on_hand, 'reserved', i.reserved, 'min', i.min_stock))
              from public.inventory_levels i where i.variant_id = v.id), '{}'), count(*) over ()
  from public.product_variants v join public.products p on p.id = v.product_id
  where p.type = 'simple'
    and (coalesce(trim(p_text), '') = '' or strpos(private.normalizar(p.name || ' ' || v.name || ' ' || v.sku), private.normalizar(p_text)) > 0 or v.barcode = trim(p_text))
    and (not p_low or exists (select 1 from public.inventory_levels i where i.variant_id = v.id and i.min_stock > 0 and i.on_hand - i.reserved <= i.min_stock))
  order by p.name, v.sort_order, v.name limit least(p_limit, 200) offset p_offset;
end $$;

create function public.panel_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_hoy timestamptz := date_trunc('day', now() at time zone 'America/Santo_Domingo') at time zone 'America/Santo_Domingo';
begin
  perform private.require_operator();
  select jsonb_build_object(
    'atender', (select count(*) from public.orders where status in ('recibido', 'confirmado', 'preparando')),
    'traslados', (select count(*) from public.stock_transfers where status in ('pendiente', 'en_transito')),
    'fallidos', (select count(*) from public.orders where status = 'intento_fallido'),
    'devoluciones', (select count(*) from public.returns where status in ('solicitada', 'recibida')),
    'por_agotarse', (select count(distinct variant_id) from public.inventory_levels where min_stock > 0 and on_hand - reserved <= min_stock)) into v;
  if not private.is_admin() then return v; end if;
  return v || jsonb_build_object(
    'pagos', (select count(*) from public.payments y join public.orders o on o.id = y.order_id where y.status = 'en_revision' and o.status = 'pago_pendiente'),
    'negocios', (select count(*) from public.businesses where status = 'pendiente'),
    -- Venta: pedido confirmado que no se cancelo ni se devolvio. Ganancia: sin ITBIS, menos costo, envio pagado y comisiones.
    'ventas', (select jsonb_agg(jsonb_build_object('periodo', p.nombre, 'pedidos', s.n, 'total', s.total, 'ganancia', s.ganancia, 'sin_costo', s.sin_costo) order by p.orden)
      from (values (1, 'Hoy', v_hoy),
                   (2, 'Esta semana', date_trunc('week', v_hoy at time zone 'America/Santo_Domingo') at time zone 'America/Santo_Domingo'),
                   (3, 'Este mes', date_trunc('month', v_hoy at time zone 'America/Santo_Domingo') at time zone 'America/Santo_Domingo')) p(orden, nombre, desde)
      cross join lateral (
        select count(*) as n, coalesce(sum(o.total_cents), 0) as total,
          coalesce(sum(o.total_cents - o.itbis_cents - c.costo - coalesce(e.envio, 0) - coalesce(f.comision, 0)), 0) as ganancia,
          count(*) filter (where c.faltan > 0) as sin_costo
        from public.orders o
        cross join lateral (select coalesce(sum(k.unit_cost_cents * i.quantity), 0) as costo, count(*) filter (where k.order_item_id is null) as faltan
          from public.order_items i left join public.order_item_costs k on k.order_item_id = i.id where i.order_id = o.id) c
        left join lateral (select k.cost_cents as envio from public.shipments h join public.shipment_costs k on k.shipment_id = h.id where h.order_id = o.id) e on true
        left join lateral (select sum(k.fee_cents) as comision from public.payments y join public.payment_fees k on k.payment_id = y.id where y.order_id = o.id) f on true
        where o.created_at >= p.desde and o.status not in ('pago_pendiente', 'recibido', 'cancelado', 'devuelto')) s));
end $$;

-- ---------- Producto completo en una sola transaccion ----------
create function public.save_product(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; v_brand uuid; v_type public.product_type; x jsonb; v_variant uuid; v_orden integer := 0; k jsonb; v_component uuid;
begin
  perform private.require_admin();
  if nullif(trim(p ->> 'brand'), '') is not null then
    select id into v_brand from public.brands where lower(name) = lower(trim(p ->> 'brand'));
    if v_brand is null then
      insert into public.brands (name, slug) values (trim(p ->> 'brand'), replace(private.normalizar(p ->> 'brand'), ' ', '-')) returning id into v_brand;
    end if;
  end if;
  if v_id is null then
    insert into public.products (seller_id, category_id, brand_id, name, slug, type)
    values ((select id from public.sellers order by created_at limit 1), (p ->> 'category_id')::uuid, v_brand, p ->> 'name', p ->> 'slug', coalesce(p ->> 'type', 'simple')::public.product_type)
    returning id, type into v_id, v_type;
  else
    select type into v_type from public.products where id = v_id for update; -- el tipo no cambia despues de creado
    if not found then raise exception 'producto_no_encontrado'; end if;
  end if;
  update public.products set category_id = (p ->> 'category_id')::uuid, brand_id = v_brand, name = p ->> 'name', slug = p ->> 'slug',
    description = coalesce(p ->> 'description', ''), warranty = coalesce(p ->> 'warranty', ''), itbis_rate = (p ->> 'itbis_rate')::numeric,
    is_featured = (p ->> 'is_featured')::boolean, is_active = (p ->> 'is_active')::boolean where id = v_id;
  insert into public.wholesale_rules (product_id, min_quantity, sale_unit, units_per_box)
  values (v_id, (p ->> 'min_quantity')::integer, (p ->> 'sale_unit')::public.sale_unit, (p ->> 'units_per_box')::integer)
  on conflict (product_id) do update set min_quantity = excluded.min_quantity, sale_unit = excluded.sale_unit, units_per_box = excluded.units_per_box;

  if jsonb_array_length(p -> 'variants') = 0 then raise exception 'sin_variantes'; end if;
  for x in select * from jsonb_array_elements(p -> 'variants') loop
    v_variant := (x ->> 'id')::uuid;
    if v_variant is null then
      insert into public.product_variants (product_id, sku, price_cents) values (v_id, x ->> 'sku', (x ->> 'price_cents')::bigint) returning id into v_variant;
    elsif not exists (select 1 from public.product_variants where id = v_variant and product_id = v_id) then
      raise exception 'variante_ajena';
    end if;
    update public.product_variants set sku = x ->> 'sku', barcode = nullif(x ->> 'barcode', ''), name = x ->> 'name',
      price_cents = (x ->> 'price_cents')::bigint, offer_cents = (x ->> 'offer_cents')::bigint, offer_starts_at = (x ->> 'offer_starts_at')::timestamptz,
      offer_ends_at = (x ->> 'offer_ends_at')::timestamptz, weight_grams = (x ->> 'weight_grams')::integer, is_active = (x ->> 'is_active')::boolean, sort_order = v_orden
    where id = v_variant;
    v_orden := v_orden + 1;
    if x ->> 'cost_cents' is null then
      delete from public.variant_costs where variant_id = v_variant;
    else
      insert into public.variant_costs (variant_id, cost_cents) values (v_variant, (x ->> 'cost_cents')::bigint) on conflict (variant_id) do update set cost_cents = excluded.cost_cents;
    end if;
    delete from public.price_tiers where variant_id = v_variant;
    insert into public.price_tiers (variant_id, min_quantity, max_quantity, price_cents)
      select v_variant, (t ->> 'min')::integer, (t ->> 'max')::integer, (t ->> 'price_cents')::bigint from jsonb_array_elements(coalesce(x -> 'tiers', '[]')) t;
    if v_type = 'combo' then
      delete from public.bundle_items where bundle_variant_id = v_variant;
      if jsonb_array_length(coalesce(x -> 'components', '[]')) = 0 then raise exception 'combo_sin_piezas'; end if;
      for k in select * from jsonb_array_elements(x -> 'components') loop
        select v.id into v_component from public.product_variants v join public.products q on q.id = v.product_id where v.sku = k ->> 'sku' and q.type = 'simple';
        if v_component is null then raise exception 'pieza_no_encontrada' using detail = k ->> 'sku'; end if;
        insert into public.bundle_items values (v_variant, v_component, (k ->> 'quantity')::integer);
      end loop;
    end if;
  end loop;
  return v_id;
end $$;

create function public.save_zone(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid());
begin
  perform private.require_admin();
  insert into public.shipping_zones as z (id, name, cost_cents, min_days, max_days, method, free_from_cents, allows_cod, included_weight_grams, extra_kg_cents, preferred_warehouse_id, is_active, is_example)
  values (v_id, p ->> 'name', (p ->> 'cost_cents')::bigint, (p ->> 'min_days')::integer, (p ->> 'max_days')::integer, (p ->> 'method')::public.shipping_method,
    (p ->> 'free_from_cents')::bigint, (p ->> 'allows_cod')::boolean, (p ->> 'included_weight_grams')::integer, coalesce((p ->> 'extra_kg_cents')::bigint, 0),
    (p ->> 'preferred_warehouse_id')::uuid, (p ->> 'is_active')::boolean, false)
  on conflict (id) do update set name = excluded.name, cost_cents = excluded.cost_cents, min_days = excluded.min_days, max_days = excluded.max_days, method = excluded.method,
    free_from_cents = excluded.free_from_cents, allows_cod = excluded.allows_cod, included_weight_grams = excluded.included_weight_grams,
    extra_kg_cents = excluded.extra_kg_cents, preferred_warehouse_id = excluded.preferred_warehouse_id, is_active = excluded.is_active;
  delete from public.shipping_zone_areas where zone_id = v_id;
  insert into public.shipping_zone_areas (zone_id, municipality_code, sector)
    select v_id, a ->> 'municipality_code', nullif(trim(a ->> 'sector'), '') from jsonb_array_elements(p -> 'areas') a;
  return v_id;
end $$;

-- Solo el servidor busca cuentas por correo.
create function public.find_user_by_email(p_email text) returns uuid language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(trim(p_email))
$$;

-- ---------- Tiempo real: un aviso vacio por pedido. La pagina vuelve a pedir los datos al servidor, que comprueba el permiso. ----------
create function private.notify_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'cambio', 'pedido:' || new.order_id, false);
  return null;
end $$;
create trigger order_status_history_aviso after insert on public.order_status_history for each row execute function private.notify_order();
create trigger payments_aviso after update of status on public.payments for each row execute function private.notify_order();
create trigger shipments_aviso after insert or update on public.shipments for each row execute function private.notify_order();

revoke execute on all functions in schema private from public;
do $$
declare f text;
begin
  foreach f in array array['set_order_status(uuid, public.order_status, text)', 'review_payment(uuid, boolean, text)', 'mark_refunded(uuid)', 'assign_courier(uuid, uuid)',
    'change_warehouse(uuid, uuid)', 'save_shipment(uuid, text, text, text, bigint)', 'deliver_order(uuid, text, text)', 'fail_delivery(uuid, text, boolean)',
    'set_cod_blocked(boolean, uuid, text)', 'adjust_stock(uuid, uuid, public.movement_type, integer, text)', 'set_min_stock(uuid, uuid, integer)',
    'create_transfer(uuid, uuid, jsonb)', 'advance_transfer(uuid, public.transfer_status)', 'create_return(uuid, integer, text)',
    'review_return(uuid, public.return_status, uuid)', 'inventory_search(text, boolean, integer, integer)', 'panel_summary()', 'save_product(jsonb)', 'save_zone(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon; grant execute on function public.%1$s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.find_user_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_by_email(text) to service_role;
