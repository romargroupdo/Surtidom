-- Tarjetas de productos concretos (favoritos), en el orden pedido.
create function public.tarjetas_por_id(p_ids uuid[]) returns setof public.tarjeta_producto
language sql stable security definer set search_path = '' as $$
  select p.id, p.slug, p.name, b.name, c.name, img.storage_path, img.alt, x.vigente, x.lista, x.varios,
         private.stock_state(x.unidades), p.created_at > now() - interval '30 days', p.is_example, count(*) over ()
  from unnest(p_ids[1:200]) with ordinality as u (id, orden)
  join public.products p on p.id = u.id and p.is_active
  join public.categories c on c.id = p.category_id
  left join public.brands b on b.id = p.brand_id
  cross join lateral (
    select (array_agg(v.price_cents::bigint order by private.retail_cents(v), v.price_cents))[1] as lista,
           min(private.retail_cents(v)) as vigente,
           min(private.retail_cents(v)) <> max(private.retail_cents(v)) as varios,
           max(private.available_units(v.id)) as unidades
    from public.product_variants v where v.product_id = p.id and v.is_active) x
  left join lateral (select storage_path, alt from public.product_images i where i.product_id = p.id
                     order by i.sort_order, i.id limit 1) img on true
  where x.vigente is not null
  order by u.orden
$$;
grant execute on function public.tarjetas_por_id(uuid[]) to anon, authenticated, service_role;
