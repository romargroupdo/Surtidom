-- Motor de precios, disponibilidad y busqueda del catalogo.

insert into public.store_settings (key, value, label, is_public) values
  ('existencia_baja', '5', 'Mostrar "Quedan pocas" desde esta cantidad', false);

-- ---------- Precio vigente al detalle: oferta activa o detalle ----------
create function private.offer_active(v public.product_variants) returns boolean
language sql stable set search_path = '' as $$
  select v.offer_cents is not null
    and coalesce(v.offer_starts_at <= now(), true)
    and coalesce(v.offer_ends_at > now(), true)
$$;
create function private.retail_cents(v public.product_variants) returns bigint
language sql stable set search_path = '' as $$
  select case when private.offer_active(v) then v.offer_cents else v.price_cents end::bigint
$$;

-- ---------- Motor de precios ----------
-- Prioridad: especial del negocio > escala > oferta > detalle, sin pasar nunca del vigente al detalle.
-- Las variantes del mismo producto suman para el minimo y la escala.
-- p_business = null calcula al detalle.
create function private.price_lines(p_business uuid, p_items jsonb)
returns table (variant_id uuid, product_id uuid, quantity integer, unit_cents bigint, rule public.price_rule)
language sql stable security definer set search_path = '' as $$
  with pedidas as (
    select (x ->> 'variant_id')::uuid as id, sum((x ->> 'quantity')::integer)::integer as qty
    from jsonb_array_elements(p_items) x group by 1
  ), base as (
    select v.id, v.product_id, q.qty, private.retail_cents(v) as vigente, private.offer_active(v) as en_oferta,
           sum(q.qty) over (partition by v.product_id) as qty_producto
    from pedidas q
    join public.product_variants v on v.id = q.id and v.is_active
    join public.products p on p.id = v.product_id and p.is_active
  ), mayor as (
    select b.*, esp.price_cents as especial,
           case
             when p_business is null then null
             when b.qty_producto < coalesce(r.min_quantity, 1) then null
             when r.sale_unit = 'caja' and b.qty % r.units_per_box <> 0 then null
             else coalesce(esp.price_cents, esc.price_cents)
           end as por_mayor
    from base b
    left join public.wholesale_rules r on r.product_id = b.product_id
    left join public.business_prices esp on esp.variant_id = b.id and esp.business_id = p_business
      and esp.starts_at <= now() and coalesce(esp.ends_at > now(), true)
    left join public.price_tiers esc on esc.variant_id = b.id
      and b.qty_producto >= esc.min_quantity and b.qty_producto <= coalesce(esc.max_quantity, 2147483647)
  )
  select id, product_id, qty, least(vigente, por_mayor),
         (case when por_mayor < vigente then case when especial is not null then 'especial' else 'escala' end
               when en_oferta then 'oferta' else 'detalle' end)::public.price_rule
  from mayor
$$;

-- Cotiza para quien llama. El navegador manda variantes y cantidades; nunca precios ni el tipo de cuenta.
create function public.quote_cart(p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_business uuid := private.approved_business_id();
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

-- ---------- Disponibilidad: el publico recibe un estado, nunca la cantidad ----------
create function private.available_units(p_variant uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.bundle_items where bundle_variant_id = p_variant) then
    (select min(coalesce((select sum(i.on_hand - i.reserved) from public.inventory_levels i
                          join public.warehouses w on w.id = i.warehouse_id and w.is_active
                          where i.variant_id = b.component_variant_id), 0) / b.quantity)::bigint
     from public.bundle_items b where b.bundle_variant_id = p_variant)
  else
    (select coalesce(sum(i.on_hand - i.reserved), 0)::bigint from public.inventory_levels i
     join public.warehouses w on w.id = i.warehouse_id and w.is_active where i.variant_id = p_variant)
  end
$$;
create function private.stock_state(p_units bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_units <= 0 then 'agotado'
    when p_units <= coalesce((select (value #>> '{}')::integer from public.store_settings where key = 'existencia_baja'), 5) then 'pocas'
    else 'disponible' end
$$;

create type public.variante_publica as (
  id uuid, name text, sku text, price_cents bigint, retail_cents bigint, stock text);
create function public.variantes_publicas(p_product uuid) returns setof public.variante_publica
language sql stable security definer set search_path = '' as $$
  select v.id, v.name, v.sku, v.price_cents::bigint, private.retail_cents(v), private.stock_state(private.available_units(v.id))
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.product_id = p_product and v.is_active and p.is_active
  order by v.sort_order, v.name
$$;

-- ---------- Busqueda ----------
create function private.normalizar(p text) returns text
language sql stable set search_path = '' as $$
  select trim(regexp_replace(lower(extensions.unaccent(coalesce(p, ''))), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function private.product_search_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.search_text := private.normalizar(
    new.name || ' ' || new.description || ' ' ||
    coalesce((select name from public.brands where id = new.brand_id), '') || ' ' ||
    coalesce((select name from public.categories where id = new.category_id), ''));
  return new;
end $$;

create type public.tarjeta_producto as (
  id uuid, slug text, name text, brand text, category text, image_path text, image_alt text,
  retail_cents bigint, price_cents bigint, varios_precios boolean, stock text,
  es_nuevo boolean, is_example boolean, total bigint);

-- Cada palabra debe aparecer o parecerse a una del producto (tolera acentos y errores de escritura).
create function public.buscar_productos(
  p_texto text default null, p_categoria text default null, p_marcas text[] default null,
  p_min bigint default null, p_max bigint default null, p_disponibles boolean default false,
  p_solo text default null, p_orden text default 'relevancia', p_limite integer default 24, p_desde integer default 0)
returns setof public.tarjeta_producto
language sql stable security definer set search_path = '' as $$
  with palabras as (
    select w from (select distinct unnest(string_to_array(left(private.normalizar(p_texto), 80), ' ')) w) s
    where char_length(w) > 1 and w not in ('de', 'del', 'para', 'con', 'el', 'la', 'los', 'las', 'un', 'una', 'en', 'al', 'por', 'mi', 'tu')
  ), candidatos as (
    select p.*, b.name as marca, c.name as categoria,
      case when private.normalizar(p_texto) = '' then 0 else
        extensions.word_similarity(private.normalizar(p_texto), private.normalizar(p.name)) * 2
        + extensions.word_similarity(private.normalizar(p_texto), p.search_text) end as puntos
    from public.products p
    join public.categories c on c.id = p.category_id and c.is_active
    left join public.brands b on b.id = p.brand_id
    where p.is_active
      and (p_categoria is null or c.slug = p_categoria)
      and (p_marcas is null or cardinality(p_marcas) = 0 or b.slug = any (p_marcas))
      and (p_solo is distinct from 'combos' or p.type = 'combo')
      and (private.normalizar(p_texto) = ''
        or (exists (select 1 from palabras) and not exists (
              select 1 from palabras where strpos(p.search_text, w) = 0
                and extensions.word_similarity(w, p.search_text) < 0.5))
        or exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_active
                   and lower(trim(p_texto)) in (lower(v.sku), v.barcode)))
  ), con_precio as (
    select c.*, x.*
    from candidatos c
    cross join lateral (
      select (array_agg(v.price_cents::bigint order by private.retail_cents(v), v.price_cents))[1] as lista,
             min(private.retail_cents(v)) as vigente,
             min(private.retail_cents(v)) <> max(private.retail_cents(v)) as varios,
             bool_or(private.offer_active(v)) as oferta,
             max(private.available_units(v.id)) as unidades
      from public.product_variants v where v.product_id = c.id and v.is_active) x
    where x.vigente is not null
      and (p_min is null or x.vigente >= p_min)
      and (p_max is null or x.vigente <= p_max)
      and (not coalesce(p_disponibles, false) or x.unidades > 0)
      and (p_solo is distinct from 'ofertas' or x.oferta)
  ), con_ventas as (
    select c.*, case when p_orden = 'vendidos' then
        (select coalesce(sum(i.quantity), 0) from public.order_items i
         join public.product_variants v on v.id = i.variant_id
         join public.orders o on o.id = i.order_id
         where v.product_id = c.id and o.status not in ('pago_pendiente', 'cancelado', 'devuelto')) else 0 end as vendidos
    from con_precio c
  )
  select c.id, c.slug, c.name, c.marca, c.categoria, img.storage_path, img.alt, c.vigente, c.lista, c.varios,
         private.stock_state(c.unidades), c.created_at > now() - interval '30 days', c.is_example, count(*) over ()
  from con_ventas c
  left join lateral (select storage_path, alt from public.product_images i where i.product_id = c.id
                     order by i.sort_order, i.id limit 1) img on true
  -- "Mas vendidos" solo muestra productos con ventas reales.
  where p_orden <> 'vendidos' or c.vendidos > 0
  order by
    case when p_orden = 'vendidos' then c.vendidos end desc nulls last,
    case when p_orden = 'precio_asc' then c.vigente end asc nulls last,
    case when p_orden = 'precio_desc' then c.vigente end desc nulls last,
    case when p_orden = 'nuevos' then c.created_at end desc nulls last,
    (c.unidades > 0) desc, c.puntos desc, c.is_featured desc, c.created_at desc, c.id
  limit least(greatest(p_limite, 1), 60) offset greatest(p_desde, 0)
$$;

-- Precio al por mayor mas bajo por producto. Corre con los permisos de quien llama: RLS decide.
create function public.precios_mayor_desde(p_productos uuid[]) returns table (product_id uuid, desde_cents bigint)
language sql stable security invoker set search_path = '' as $$
  select v.product_id, min(least(coalesce(e.price_cents, t.price_cents), v.price_cents))::bigint
  from public.product_variants v
  left join public.price_tiers t on t.variant_id = v.id
  left join public.business_prices e on e.variant_id = v.id
    and e.starts_at <= now() and coalesce(e.ends_at > now(), true)
    and e.business_id = private.approved_business_id()
  where v.product_id = any (p_productos) and v.is_active and coalesce(e.price_cents, t.price_cents) is not null
  group by v.product_id
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.approved_business_id(), private.staff_role(), private.is_admin(), private.is_operator(),
  private.can_read_order(uuid), private.owns_or_operates_order(uuid) to anon, authenticated, service_role;
-- El texto de busqueda se calcula al guardar productos con la sesion del administrador.
grant execute on function private.normalizar(text) to authenticated, service_role;

grant execute on function public.quote_cart(jsonb) to anon, authenticated, service_role;
grant execute on function public.variantes_publicas(uuid) to anon, authenticated, service_role;
grant execute on function public.buscar_productos(text, text, text[], bigint, bigint, boolean, text, text, integer, integer)
  to anon, authenticated, service_role;
grant execute on function public.precios_mayor_desde(uuid[]) to authenticated, service_role;

-- ---------- Banners iniciales de la marca (editables en el panel) ----------
insert into public.banners (title, body, button_label, link, tone, sort_order) values
  ('Accesorios para tu día a día', 'Cargadores, cables, audífonos y más', 'Ver categorías', '/categorias', 'amarillo', 1),
  ('Surte tu negocio', 'Solicita precios por volumen', 'Abrir cuenta', '/cuenta/negocio', 'negro', 2);

-- ---------- Datos de ejemplo: se borran de una vez ----------
create function public.borrar_ejemplos() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_variantes uuid[]; v_total integer;
begin
  select coalesce(array_agg(v.id), '{}') into v_variantes
  from public.product_variants v join public.products p on p.id = v.product_id where p.is_example;
  if exists (select 1 from public.stock_reservations where variant_id = any (v_variantes) and status = 'activa') then
    raise exception 'Hay pedidos abiertos con productos de ejemplo. Entregalos o cancelalos primero.' using errcode = '23503';
  end if;
  if exists (select 1 from public.bundle_items b
             join public.product_variants v on v.id = b.bundle_variant_id join public.products p on p.id = v.product_id
             where b.component_variant_id = any (v_variantes) and not p.is_example) then
    raise exception 'Un combo tuyo usa productos de ejemplo. Cambialo primero.' using errcode = '23503';
  end if;
  delete from public.stock_reservations where variant_id = any (v_variantes);
  delete from public.stock_transfer_items where variant_id = any (v_variantes);
  delete from public.inventory_movements where variant_id = any (v_variantes);
  delete from public.inventory_levels where variant_id = any (v_variantes);
  delete from public.bundle_items where bundle_variant_id = any (v_variantes);
  delete from public.products where is_example;
  get diagnostics v_total = row_count;
  delete from public.brands b where b.slug like 'ejemplo-%' and not exists (select 1 from public.products p where p.brand_id = b.id);
  delete from public.banners where is_example;
  delete from public.shipping_zones where is_example;
  return v_total;
end $$;
grant execute on function public.borrar_ejemplos() to service_role;
