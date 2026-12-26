-- Tablero del Resumen. Usa las mismas cuentas que los reportes para que los numeros siempre coincidan.
create function public.sales_dashboard(p_from date, p_to date, p_prev_from date, p_prev_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ahora timestamp := now() at time zone 'America/Santo_Domingo';
  v_forma text := case when p_from = p_to then 'HH24' else 'YYYY-MM-DD' end;
  v_hasta timestamp;
  r jsonb;
begin
  perform private.require_admin();
  if p_prev_from is null or p_prev_to is null or p_prev_to < p_prev_from or p_prev_to - p_prev_from > 366 then raise exception 'periodo_no_valido'; end if;
  r := public.sales_report(p_from, p_to);
  -- Si el periodo termina hoy, el anterior se corta a esta misma hora: comparar un dia a medias con uno completo enganaria.
  v_hasta := case when p_to = v_ahora::date then p_prev_to + v_ahora::time else (p_prev_to + 1)::timestamp end;
  return (
    with a as materialized (select x ->> 'numero' as numero, (x ->> 'fecha')::timestamptz as fecha, (x ->> 'total')::bigint as total, (x ->> 'ganancia')::bigint as ganancia
        from jsonb_array_elements(r -> 'pedidos') x),
      b as materialized (select created_at as fecha, total, profit as ganancia
        from private.order_accounts(p_prev_from::timestamp at time zone 'America/Santo_Domingo', v_hasta at time zone 'America/Santo_Domingo') where sold),
      p as (select x, (x ->> 'total')::bigint as total, row_number() over (order by (x ->> 'unidades')::bigint desc, (x ->> 'total')::bigint desc) as u,
          row_number() over (order by (x ->> 'total')::bigint desc) as t, row_number() over (order by (x ->> 'margen')::bigint desc) as m
        from jsonb_array_elements(r -> 'productos') x)
    select jsonb_build_object(
      'totales', r -> 'totales', 'zonas', r -> 'zonas', 'clientes', r -> 'clientes',
      'anterior', (select jsonb_build_object('pedidos', count(*), 'total', coalesce(sum(total), 0), 'ganancia', coalesce(sum(ganancia), 0)) from b),
      'serie', (select coalesce(jsonb_agg(to_jsonb(s) order by s.t), '[]') from (
          select to_char(fecha at time zone 'America/Santo_Domingo', v_forma) as t, count(*) as pedidos, sum(total) as total, sum(ganancia) as ganancia from a group by 1) s),
      'serie_anterior', (select coalesce(jsonb_agg(to_jsonb(s) order by s.t), '[]') from (
          select to_char(fecha at time zone 'America/Santo_Domingo', v_forma) as t, count(*) as pedidos, sum(total) as total, sum(ganancia) as ganancia from b group by 1) s),
      'productos', (select coalesce(jsonb_agg(x order by total desc), '[]') from p where u <= 8 or t <= 8 or m <= 8),
      'categorias', (select coalesce(jsonb_agg(to_jsonb(g) order by g.total desc, g.nombre), '[]') from (
          select coalesce(c.name, 'Sin categoría') as nombre, sum(p.total) as total from p
            left join public.product_variants v on v.sku = p.x ->> 'sku' left join public.products q on q.id = v.product_id left join public.categories c on c.id = q.category_id group by 1) g),
      'metodos', (select coalesce(jsonb_agg(to_jsonb(g) order by g.total desc, g.nombre), '[]') from (
          select coalesce(y.name, 'Sin método') as nombre, count(*) as pedidos, sum(a.total) as total from a
            left join lateral (select m.name from public.orders o join public.payments k on k.order_id = o.id join public.payment_methods m on m.code = k.method_code
              where o.number = a.numero order by k.created_at desc limit 1) y on true group by 1) g)));
end $$;
revoke execute on function public.sales_dashboard(date, date, date, date) from public, anon;
grant execute on function public.sales_dashboard(date, date, date, date) to authenticated;
