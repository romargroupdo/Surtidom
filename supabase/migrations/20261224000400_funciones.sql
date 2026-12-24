-- Ayudantes de permisos y reglas que la base de datos hace cumplir siempre.

create function private.staff_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select role from public.staff_members where user_id = auth.uid() and is_active
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff_role()) = 'admin', false)
$$;
-- Administrador o encargado de almacen.
create function private.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff_role()) in ('admin', 'almacen'), false)
$$;
create function private.approved_business_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.businesses where user_id = auth.uid() and status = 'aprobado'
$$;
-- Evitan recursion entre politicas y dan acceso a las filas hijas de un pedido.
create function private.can_read_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o where o.id = p_order and (
      o.user_id = auth.uid()
      or private.is_operator()
      or (o.courier_id = auth.uid() and private.staff_role() = 'repartidor')))
$$;
create function private.owns_or_operates_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_operator()
    or exists (select 1 from public.orders o where o.id = p_order and o.user_id = auth.uid())
$$;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- ---------- Perfil automatico. El rol nunca sale de los datos del registro ----------
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g');
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id,
          left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120),
          case when v_phone ~ '^(809|829|849)[0-9]{7}$' then v_phone end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- Negocios ----------
create function private.business_resubmit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'rechazado' and new.status = 'rechazado' and auth.uid() = old.user_id then
    new.status := 'pendiente';
    new.review_note := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;
create trigger businesses_resubmit before update on public.businesses
  for each row execute function private.business_resubmit();

create function public.review_business(p_business uuid, p_status public.business_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_status = 'pendiente' then
    raise exception 'Estado no valido' using errcode = '22023';
  end if;
  if p_status in ('rechazado', 'suspendido') and char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Indica el motivo' using errcode = '22023';
  end if;
  update public.businesses
     set status = p_status, review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_business;
  if not found then
    raise exception 'Negocio no encontrado' using errcode = 'P0002';
  end if;
end $$;

-- ---------- Una sola direccion principal; la primera lo es sola ----------
create function private.single_default_address() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not new.is_default and tg_op = 'INSERT'
     and not exists (select 1 from public.addresses where user_id = new.user_id and is_default) then
    new.is_default := true;
  end if;
  if new.is_default then
    update public.addresses set is_default = false
     where user_id = new.user_id and is_default and id <> new.id;
  end if;
  return new;
end $$;
create trigger addresses_default before insert or update on public.addresses
  for each row execute function private.single_default_address();

-- ---------- Siempre queda al menos un administrador ----------
create function private.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active
     and not exists (select 1 from public.staff_members where role = 'admin' and is_active) then
    raise exception 'Debe quedar al menos un administrador activo' using errcode = '23514';
  end if;
  return null;
end $$;
create trigger staff_keep_one_admin after update or delete on public.staff_members
  for each row execute function private.keep_one_admin();

-- ---------- Busqueda sin acentos ----------
create function private.product_search_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.search_text := lower(extensions.unaccent(
    new.name || ' ' || new.description || ' ' ||
    coalesce((select name from public.brands where id = new.brand_id), '') || ' ' ||
    coalesce((select name from public.categories where id = new.category_id), '')));
  return new;
end $$;
create trigger products_search before insert or update on public.products
  for each row execute function private.product_search_text();

-- ---------- Estados del pedido ----------
create function private.valid_transition(p_from public.order_status, p_to public.order_status) returns boolean
language sql immutable set search_path = '' as $$
  select case p_from
    when 'pago_pendiente' then p_to in ('confirmado', 'cancelado')
    when 'recibido' then p_to in ('confirmado', 'cancelado')
    when 'confirmado' then p_to in ('preparando', 'cancelado')
    when 'preparando' then p_to in ('despachado', 'cancelado')
    when 'despachado' then p_to in ('en_camino', 'devuelto')
    when 'en_camino' then p_to in ('entregado', 'intento_fallido')
    when 'intento_fallido' then p_to in ('en_camino', 'devuelto')
    when 'entregado' then p_to = 'devuelto'
    else false end
$$;
create function private.check_order_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('pago_pendiente', 'recibido') then
      raise exception 'Estado inicial no valido: %', new.status using errcode = '23514';
    end if;
  elsif new.status is distinct from old.status then
    if not private.valid_transition(old.status, new.status) then
      raise exception 'Cambio de estado no valido: % a %', old.status, new.status using errcode = '23514';
    end if;
    if new.status = 'despachado' and new.needs_transfer then
      raise exception 'Falta completar el traslado antes de despachar' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger orders_check_status before insert or update on public.orders
  for each row execute function private.check_order_status();

create function private.log_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, to_status, changed_by)
    values (new.id, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), nullif(current_setting('app.status_note', true), ''));
  end if;
  return null;
end $$;
create trigger orders_log_status after insert or update on public.orders
  for each row execute function private.log_order_status();

-- ---------- Registro de cambios ----------
create function private.audit() returns trigger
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
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'key', v_row ->> 'code', v_row ->> 'user_id',
                   concat_ws(':', v_row ->> 'warehouse_id', v_row ->> 'variant_id', v_row ->> 'product_id')),
          v_old, v_new);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'product_variants', 'variant_costs', 'wholesale_rules', 'price_tiers', 'business_prices',
    'inventory_levels', 'orders', 'payments', 'payment_proofs', 'payment_methods', 'businesses',
    'staff_members', 'store_settings', 'shipping_zones', 'coupons'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
      for each row execute function private.audit()', t || '_audit', t);
  end loop;
  foreach t in array array[
    'profiles', 'businesses', 'addresses', 'products', 'product_variants', 'variant_costs',
    'inventory_levels', 'orders', 'shipments', 'payments', 'store_settings', 'help_pages', 'carts'] loop
    execute format('create trigger %I before update on public.%I
      for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

create function private.audit_is_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'El registro de cambios no se edita ni se borra' using errcode = '42501';
end $$;
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function private.audit_is_append_only();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_is_append_only();

-- ---------- Limite de intentos (solo servidor) ----------
-- Devuelve true si el intento esta permitido.
create function public.hit_rate_limit(p_action text, p_key_hash text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_attempts integer;
begin
  insert into public.rate_limits as r (action, key_hash) values (p_action, p_key_hash)
  on conflict (action, key_hash) do update set
    attempts = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.attempts + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning attempts into v_attempts;
  return v_attempts <= p_max;
end $$;
