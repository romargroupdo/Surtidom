-- Reportes, comision de pago y tasa de rechazo.

-- customer_rejected se borra al volver a permitir el pago al recibir; el reporte necesita el hecho original.
alter table public.shipments add column was_rejected boolean not null default false;
update public.shipments set was_rejected = true where customer_rejected;
create function private.keep_rejection() returns trigger language plpgsql set search_path = '' as $$
begin
  new.was_rejected := new.was_rejected or new.customer_rejected;
  return new;
end $$;
create trigger shipments_rechazo before insert or update on public.shipments for each row execute function private.keep_rejection();

create index if not exists orders_created_idx on public.orders (created_at);
create trigger payment_fees_audit after insert or update or delete on public.payment_fees for each row execute function private.audit();
create trigger shipment_costs_audit after insert or update or delete on public.shipment_costs for each row execute function private.audit();

-- El registro identifica estas filas por su pago o su envio.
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
          coalesce(v_row ->> 'id', v_row ->> 'key', v_row ->> 'code', v_row ->> 'user_id', v_row ->> 'payment_id', v_row ->> 'shipment_id',
                   concat_ws(':', v_row ->> 'warehouse_id', v_row ->> 'variant_id', v_row ->> 'product_id')),
          v_old, v_new);
  return null;
end $$;

-- La unica cuenta de ganancia. Venta: pedido confirmado que no se cancelo ni se devolvio.
-- Ganancia = venta sin ITBIS, menos costo, envio que paga la tienda y comisiones.
create function private.order_accounts(p_from timestamptz, p_to timestamptz)
returns table (id uuid, number text, created_at timestamptz, status public.order_status, sold boolean, client text, zone text, total bigint, itbis bigint, cost bigint, missing_cost integer, shipping bigint, fee bigint, profit bigint, dispatched boolean, rejected boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, o.number, o.created_at, o.status, o.status not in ('pago_pendiente', 'recibido', 'cancelado', 'devuelto'),
    case when o.business_id is not null then 'negocio' when o.user_id is not null then 'persona' else 'invitado' end,
    coalesce(z.name, 'Zona eliminada'), o.total_cents::bigint, o.itbis_cents::bigint, c.costo, c.faltan, e.envio, f.comision,
    o.total_cents - o.itbis_cents - c.costo - e.envio - f.comision,
    exists (select 1 from public.order_status_history h where h.order_id = o.id and h.to_status = 'despachado'), coalesce(e.rechazo, false)
  from public.orders o
  left join public.shipping_zones z on z.id = o.zone_id
  cross join lateral (select coalesce(sum(k.unit_cost_cents * i.quantity), 0)::bigint as costo, (count(*) filter (where k.order_item_id is null))::integer as faltan
    from public.order_items i left join public.order_item_costs k on k.order_item_id = i.id where i.order_id = o.id) c
  cross join lateral (select coalesce(sum(k.cost_cents), 0)::bigint as envio, bool_or(h.was_rejected) as rechazo
    from public.shipments h left join public.shipment_costs k on k.shipment_id = h.id where h.order_id = o.id) e
  cross join lateral (select coalesce(sum(k.fee_cents), 0)::bigint as comision
    from public.payments y join public.payment_fees k on k.payment_id = y.id where y.order_id = o.id) f
  where o.created_at >= p_from and (p_to is null or o.created_at < p_to)
$$;

create or replace function public.panel_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_hoy timestamp := date_trunc('day', now() at time zone 'America/Santo_Domingo'); v_semana timestamp := date_trunc('week', v_hoy); v_mes timestamp := date_trunc('month', v_hoy);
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
    'ventas', (
      with a as materialized (select * from private.order_accounts(least(v_semana, v_mes) at time zone 'America/Santo_Domingo', null) where sold)
      select jsonb_agg(jsonb_build_object('periodo', p.nombre, 'pedidos', s.n, 'total', s.total, 'ganancia', s.ganancia, 'sin_costo', s.sin_costo) order by p.orden)
      from (values (1, 'Hoy', v_hoy), (2, 'Esta semana', v_semana), (3, 'Este mes', v_mes)) p(orden, nombre, desde)
      cross join lateral (select count(*) as n, coalesce(sum(a.total), 0) as total, coalesce(sum(a.profit), 0) as ganancia, count(*) filter (where a.missing_cost > 0) as sin_costo
        from a where a.created_at >= p.desde at time zone 'America/Santo_Domingo') s));
end $$;

-- Reporte de un periodo, por fecha del pedido en hora de Santo Domingo. Ambos dias se incluyen.
create function public.sales_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := p_from::timestamp at time zone 'America/Santo_Domingo'; v_to timestamptz := (p_to + 1)::timestamp at time zone 'America/Santo_Domingo';
begin
  perform private.require_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'periodo_no_valido'; end if;
  return (
    with a as materialized (select * from private.order_accounts(v_from, v_to)),
    -- Descuento repartido por articulo con el mismo redondeo acumulado de la compra: la suma da exacta.
    i as (
      select x.product_name, x.variant_name, x.sku, x.quantity, x.itbis_cents, coalesce(k.unit_cost_cents, 0) * x.quantity as costo, k.order_item_id is null as sin_costo,
        x.line_total_cents - (round(o.discount_cents * (sum(x.line_total_cents) over w)::numeric / greatest(o.subtotal_cents, 1))
          - round(o.discount_cents * (sum(x.line_total_cents) over w - x.line_total_cents)::numeric / greatest(o.subtotal_cents, 1)))::bigint as pagado,
        coalesce((select sum(r.quantity) from public.returns r where r.order_item_id = x.id and r.status <> 'rechazada'), 0) as devueltas
      from a join public.orders o on o.id = a.id join public.order_items x on x.order_id = a.id left join public.order_item_costs k on k.order_item_id = x.id
      where a.sold window w as (partition by x.order_id order by x.id))
    select jsonb_build_object(
      'totales', (select jsonb_build_object('pedidos', count(*) filter (where sold), 'total', coalesce(sum(total) filter (where sold), 0), 'itbis', coalesce(sum(itbis) filter (where sold), 0),
          'costo', coalesce(sum(cost) filter (where sold), 0), 'envio', coalesce(sum(shipping) filter (where sold), 0), 'comision', coalesce(sum(fee) filter (where sold), 0),
          'ganancia', coalesce(sum(profit) filter (where sold), 0), 'sin_costo', count(*) filter (where sold and missing_cost > 0),
          'gasto_devueltos', coalesce(sum(shipping + fee) filter (where status = 'devuelto'), 0),
          'despachados', count(*) filter (where dispatched), 'rechazados', count(*) filter (where dispatched and rejected)) from a),
      'productos', (select coalesce(jsonb_agg(to_jsonb(p) order by p.total desc, p.producto, p.variante), '[]') from (
          select max(product_name) as producto, max(variant_name) as variante, sku, sum(quantity) as unidades, sum(devueltas) as devueltas, sum(pagado) as total,
            sum(pagado - itbis_cents - costo) as margen, bool_or(sin_costo) as sin_costo from i group by sku) p),
      'zonas', (select coalesce(jsonb_agg(to_jsonb(g) order by g.total desc, g.nombre), '[]') from (
          select zone as nombre, count(*) filter (where sold) as pedidos, coalesce(sum(total) filter (where sold), 0) as total, coalesce(sum(profit) filter (where sold), 0) as ganancia,
            count(*) filter (where dispatched) as despachados, count(*) filter (where dispatched and rejected) as rechazados from a group by zone having bool_or(sold or dispatched)) g),
      'clientes', (select coalesce(jsonb_agg(to_jsonb(g) order by g.total desc, g.nombre), '[]') from (
          select client as nombre, count(*) filter (where sold) as pedidos, coalesce(sum(total) filter (where sold), 0) as total, coalesce(sum(profit) filter (where sold), 0) as ganancia,
            count(*) filter (where dispatched) as despachados, count(*) filter (where dispatched and rejected) as rechazados from a group by client having bool_or(sold or dispatched)) g),
      'pedidos', (select coalesce(jsonb_agg(jsonb_build_object('numero', number, 'fecha', created_at, 'estado', status, 'cliente', client, 'zona', zone, 'total', total, 'itbis', itbis,
          'costo', cost, 'envio', shipping, 'comision', fee, 'ganancia', profit, 'sin_costo', missing_cost > 0) order by created_at desc), '[]') from a where sold)));
end $$;

-- Comision que cobra el banco, la procesadora o el mensajero por cobrar. Vacio la quita.
create function public.save_payment_fee(p_payment uuid, p_fee_cents bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.payments where id = p_payment) then raise exception 'pago_no_encontrado'; end if;
  if p_fee_cents is null then
    delete from public.payment_fees where payment_id = p_payment;
  else
    insert into public.payment_fees (payment_id, fee_cents) values (p_payment, p_fee_cents) on conflict (payment_id) do update set fee_cents = excluded.fee_cents;
  end if;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function private.order_accounts(timestamptz, timestamptz), private.keep_rejection() from anon, authenticated;
revoke execute on function public.sales_report(date, date), public.save_payment_fee(uuid, bigint) from public, anon;
grant execute on function public.sales_report(date, date), public.save_payment_fee(uuid, bigint) to authenticated;
