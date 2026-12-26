-- Envios con Juyendo (business.juyendo.do). El token vive solo en el servidor; aqui se guarda el resultado.

-- Donde recoge el mensajero en cada almacen. Lleva la cedula de quien envia: solo administradores.
create table public.juyendo_pickups (
  warehouse_id uuid primary key references public.warehouses on delete cascade,
  sender_name text not null check (char_length(sender_name) between 2 and 120),
  sender_phone public.telefono_rd not null,
  sender_document text not null check (sender_document ~ '^([0-9]{11}|[A-Z0-9]{5,20})$'),
  address text not null check (char_length(address) between 5 and 255),
  instructions text not null default '' check (char_length(instructions) <= 255),
  latitude numeric(9,6) not null check (latitude between 17 and 20.5),
  longitude numeric(9,6) not null check (longitude between -72.5 and -68)
);
-- Un registro por intento de envio. Su id es la clave que evita crear o cobrar dos veces. La cedula del cliente no se guarda.
create table public.juyendo_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  external_id text unique,
  code text unique,
  is_test boolean not null default false,
  state text not null default 'creando' check (state in ('creando', 'pendiente', 'confirmado', 'rechazado', 'cancelado')),
  status text,
  status_name text,
  status_at timestamptz,
  reason text,
  first_total_cents public.centavos,
  created_at timestamptz not null default now()
);
create index juyendo_shipments_order_idx on public.juyendo_shipments (order_id, created_at desc);
create unique index juyendo_un_envio_activo on public.juyendo_shipments (order_id) where state in ('creando', 'pendiente', 'confirmado');
create table public.juyendo_events (id text primary key, received_at timestamptz not null default now());

alter table public.juyendo_pickups enable row level security;
alter table public.juyendo_shipments enable row level security;
alter table public.juyendo_events enable row level security;
revoke all on public.juyendo_pickups, public.juyendo_shipments, public.juyendo_events from anon, authenticated;
grant select, insert, update, delete on public.juyendo_pickups to authenticated;
grant all on public.juyendo_pickups, public.juyendo_shipments, public.juyendo_events to service_role;
create policy juyendo_pickups_admin on public.juyendo_pickups for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Aparta el intento antes de llamar a Juyendo. Si uno anterior quedo a medias, devuelve el mismo para repetirlo sin duplicar.
create function public.juyendo_begin(p_order uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; v public.juyendo_shipments; v_id uuid;
begin
  perform private.require_admin();
  o := private.lock_order(p_order);
  select * into v from public.juyendo_shipments where order_id = p_order and state in ('creando', 'pendiente', 'confirmado');
  if v.state = 'creando' then return v.id; end if;
  if v.id is not null then raise exception 'juyendo_ya_enviado'; end if;
  if o.status not in ('confirmado', 'preparando') then raise exception 'juyendo_estado'; end if;
  if o.needs_transfer then raise exception 'juyendo_traslado'; end if;
  if exists (select 1 from public.payments where order_id = p_order and method_code = 'contra_entrega' and status = 'pendiente') then raise exception 'juyendo_no_cobra'; end if;
  insert into public.juyendo_shipments (order_id) values (p_order) returning id into v_id;
  return v_id;
end $$;
-- Juyendo dijo que no lo creo: se suelta el intento.
create function public.juyendo_discard(p_id uuid) returns void
language sql security definer set search_path = '' as $$ delete from public.juyendo_shipments where id = p_id and state = 'creando' $$;

-- Lleva el pedido hasta un estado pasando por los intermedios. Nunca retrocede ni toca un pedido cerrado o sin confirmar.
create function private.juyendo_advance(p_order uuid, p_target public.order_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; v_next public.order_status;
begin
  for n in 1..6 loop
    select * into o from public.orders where id = p_order;
    exit when o.status = p_target;
    v_next := case
      when o.status = 'confirmado' then 'preparando'
      when o.status = 'preparando' and not o.needs_transfer then 'despachado'
      when o.status = 'despachado' and p_target = 'devuelto' then 'devuelto'
      when o.status = 'despachado' then 'en_camino'
      when o.status = 'en_camino' and p_target = 'entregado' then 'entregado'
      when o.status = 'en_camino' and p_target in ('intento_fallido', 'devuelto') then 'intento_fallido'
      when o.status = 'intento_fallido' and p_target = 'devuelto' then 'devuelto'
      when o.status = 'intento_fallido' and p_target in ('en_camino', 'entregado') then 'en_camino'
      end;
    exit when v_next is null or (p_target = 'despachado' and o.status in ('despachado', 'en_camino', 'intento_fallido'));
    perform private.move_order(p_order, v_next, case when v_next = p_target then p_note end);
    if v_next = 'intento_fallido' then
      update public.shipments set failure_reason = coalesce(left(p_note, 300), 'Entrega fallida') where order_id = p_order;
    elsif v_next = 'devuelto' then -- igual que en el panel: nada entra a existencia hasta revisarlo
      insert into public.returns (order_id, order_item_id, quantity, reason)
      select p_order, i.id, i.quantity - x.ya, coalesce(left(p_note, 300), 'Devuelto por Juyendo') from public.order_items i
      cross join lateral (select coalesce(sum(r.quantity), 0)::integer as ya from public.returns r where r.order_item_id = i.id and r.status <> 'rechazada') x
      where i.order_id = p_order and i.quantity > x.ya;
    end if;
  end loop;
end $$;

-- Guarda lo que informa Juyendo (al crear, al consultar o por aviso) y mueve el pedido. false: ese envio no es de esta tienda.
create function public.juyendo_sync(p_envio jsonb, p_id uuid default null, p_event text default null, p_reason text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  j public.juyendo_shipments; v_order uuid; v_shipment uuid; v_state text; v_total bigint; v_extra bigint; v_cargo bigint; v_nuevo boolean;
  v_code text := p_envio ->> 'codigo_orden'; v_status text := p_envio #>> '{estado,codigo}'; v_at timestamptz := (p_envio #>> '{estado,actualizado_en}')::timestamptz;
  v_target public.order_status;
begin
  if p_id is not null then
    select * into j from public.juyendo_shipments where id = p_id;
  else
    select * into j from public.juyendo_shipments where external_id = p_envio ->> 'id';
    if j.id is null then -- el aviso puede llegar antes que la respuesta de la creacion
      select s.* into j from public.juyendo_shipments s join public.orders o on o.id = s.order_id
       where s.state = 'creando' and s.external_id is null and o.number = p_envio ->> 'referencia_externa'
         and (p_envio ->> 'creado_en')::timestamptz >= s.created_at - interval '5 minutes';
    end if;
  end if;
  if j.id is null then return false; end if;
  v_order := j.order_id;
  perform private.lock_order(v_order); -- siempre pedido primero, luego envio
  select * into j from public.juyendo_shipments where id = j.id for update;
  if j.id is null then return false; end if;
  if j.external_id is distinct from p_envio ->> 'id' and j.external_id is not null then return false; end if;
  if p_event is not null then
    insert into public.juyendo_events (id) values (p_event) on conflict do nothing;
    if not found then return true; end if;
  end if;

  v_nuevo := v_at is null or j.status_at is null or v_at >= j.status_at;
  if j.state in ('cancelado', 'rechazado') then v_nuevo := false; end if;
  v_state := case when j.state in ('cancelado', 'rechazado') then j.state when v_status = 'cancelada' and v_nuevo then 'cancelado'
    when j.state = 'confirmado' then 'confirmado' else coalesce(p_envio ->> 'confirmacion', 'pendiente') end;
  v_total := round((p_envio #>> '{cobro,total}')::numeric * 100);
  update public.juyendo_shipments set external_id = p_envio ->> 'id', code = coalesce(v_code, code), is_test = coalesce(p_envio ->> 'modo' = 'prueba', is_test), state = v_state,
    status = case when v_nuevo then coalesce(v_status, status) else status end, status_name = case when v_nuevo then coalesce(p_envio #>> '{estado,nombre}', status_name) else status_name end,
    status_at = case when v_nuevo then coalesce(v_at, status_at) else status_at end, reason = case when v_nuevo then left(p_reason, 300) else reason end,
    first_total_cents = coalesce(first_total_cents, v_total)
   where id = j.id returning * into j;

  if v_state in ('cancelado', 'rechazado') then
    select id into v_shipment from public.shipments where order_id = v_order and carrier_name = 'Juyendo' and tracking_number = j.code;
    if v_shipment is not null then
      update public.shipments set carrier_name = null, tracking_number = null, tracking_url = null where id = v_shipment;
      delete from public.shipment_costs where shipment_id = v_shipment;
    end if;
    v_cargo := round((p_envio #>> '{cancelacion,cargo}')::numeric * 100);
    if v_cargo > 0 and not j.is_test then -- lo que se pierde al cancelar tambien es costo del pedido
      insert into public.shipments (order_id) values (v_order) on conflict (order_id) do update set updated_at = now() returning id into v_shipment;
      insert into public.shipment_costs values (v_shipment, v_cargo) on conflict (shipment_id) do update set cost_cents = excluded.cost_cents;
    end if;
    return true;
  end if;
  if v_state = 'confirmado' and j.code is not null then
    insert into public.shipments (order_id, carrier_name, tracking_number) values (v_order, 'Juyendo', j.code)
    on conflict (order_id) do update set carrier_name = 'Juyendo', tracking_number = excluded.tracking_number, tracking_url = null returning id into v_shipment;
    if v_total is not null and not j.is_test then -- el ajuste por medidas puede venir dentro del total o aparte: nunca se cuenta de menos
      v_extra := coalesce(round((p_envio #>> '{cobro,ajuste_por_medidas}')::numeric * 100), 0);
      insert into public.shipment_costs values (v_shipment, greatest(v_total, j.first_total_cents + v_extra)) on conflict (shipment_id) do update set cost_cents = excluded.cost_cents;
    end if;
  end if;
  if v_nuevo then
    v_target := case v_status when 'recogido' then 'despachado' when 'en_transito' then 'despachado' when 'en_clasificacion' then 'despachado' when 'en_ruta_entrega' then 'en_camino'
      when 'entregado' then 'entregado' when 'entrega_fallida' then 'intento_fallido' when 'devuelto' then 'devuelto' end;
    if v_target is not null then perform private.juyendo_advance(v_order, v_target, nullif(trim(p_reason), '')); end if;
  end if;
  return true;
end $$;

-- Con un envio vivo en Juyendo no se cancela el pedido ni se cambia el almacen: el mensajero iria igual y al lugar equivocado.
create function private.juyendo_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if ((new.status = 'cancelado' and old.status <> 'cancelado') or new.warehouse_id <> old.warehouse_id)
     and exists (select 1 from public.juyendo_shipments where order_id = new.id and state in ('creando', 'pendiente', 'confirmado')) then
    raise exception 'juyendo_cancela_primero';
  end if;
  return new;
end $$;
create trigger orders_juyendo before update of status, warehouse_id on public.orders for each row execute function private.juyendo_guard();

revoke execute on all functions in schema private from public;
revoke execute on function private.juyendo_advance(uuid, public.order_status, text), private.juyendo_guard() from anon, authenticated;
revoke execute on function public.juyendo_begin(uuid), public.juyendo_discard(uuid), public.juyendo_sync(jsonb, uuid, text, text) from public, anon, authenticated;
grant execute on function public.juyendo_begin(uuid) to authenticated;
grant execute on function public.juyendo_discard(uuid), public.juyendo_sync(jsonb, uuid, text, text) to service_role;
