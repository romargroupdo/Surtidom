-- Lo maximo que se puede pedir siempre es un numero entero de unidades.
create or replace function private.shortages(p_items jsonb) returns jsonb
language sql stable set search_path = '' as $$
  with c as (
    select k.*, sum(k.qty) over (partition by k.component_id) as total, private.free_units(k.component_id) as libres
    from private.components(p_items) k
  )
  select coalesce(jsonb_agg(jsonb_build_object('variant_id', line_id, 'available', maximo)), '[]')
  from (select line_id, greatest(min(floor((libres - (total - qty)) / per_unit)), 0)::bigint as maximo
        from c group by line_id having bool_or(total > libres)) s
$$;
