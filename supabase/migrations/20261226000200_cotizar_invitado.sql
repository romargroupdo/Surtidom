-- El usuario es opcional: un invitado tambien cotiza.
drop function public.checkout_quote(uuid, jsonb, text, text, text, text);
create function public.checkout_quote(p_items jsonb, p_user uuid default null, p_municipality text default null,
  p_sector text default null, p_coupon text default null, p_phone text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.order_quote(p_user, p_items, p_municipality, p_sector, p_coupon, p_phone)
$$;
grant execute on function public.checkout_quote(jsonb, uuid, text, text, text, text) to service_role;
