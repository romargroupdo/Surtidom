-- Repetir el mismo estado no es un cambio: evita reemplazar la constancia de una entrega ya hecha.
create or replace function private.move_order(p_order uuid, p_status public.order_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.orders where id = p_order and status = p_status) then raise exception 'estado_repetido'; end if;
  perform set_config('app.status_note', coalesce(trim(p_note), ''), true);
  update public.orders set status = p_status where id = p_order;
  perform set_config('app.status_note', '', true);
end $$;
