-- Inventario por almacen y zonas de envio.
create type public.reservation_status as enum ('activa', 'consumida', 'liberada');
create type public.movement_type as enum ('entrada', 'ajuste', 'traslado', 'despacho', 'devolucion');
create type public.transfer_status as enum ('pendiente', 'en_transito', 'recibido', 'cancelado');
create type public.shipping_method as enum ('motorista', 'moto_app', 'paqueteria');

create table public.inventory_levels (
  warehouse_id uuid not null references public.warehouses,
  variant_id uuid not null references public.product_variants,
  on_hand integer not null default 0,
  reserved integer not null default 0,
  min_stock integer not null default 0 check (min_stock >= 0),
  updated_at timestamptz not null default now(),
  primary key (warehouse_id, variant_id),
  constraint existencia_nunca_negativa check (reserved >= 0 and reserved <= on_hand)
);
create index inventory_levels_variant_idx on public.inventory_levels (variant_id);

create table public.shipping_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  cost_cents public.centavos not null,
  min_days integer not null check (min_days >= 0),
  max_days integer not null,
  method public.shipping_method not null,
  free_from_cents public.centavos,
  allows_cod boolean not null default false,
  included_weight_grams integer check (included_weight_grams >= 0),
  extra_kg_cents public.centavos not null default 0,
  preferred_warehouse_id uuid references public.warehouses,
  is_active boolean not null default true,
  is_example boolean not null default false,
  check (max_days >= min_days)
);
create table public.shipping_zone_areas (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.shipping_zones on delete cascade,
  municipality_code text not null references public.municipalities,
  sector text check (char_length(sector) between 2 and 80)
);
-- Un municipio (o un sector suyo) pertenece a una sola zona.
create unique index shipping_zone_areas_unica
  on public.shipping_zone_areas (municipality_code, lower(coalesce(sector, '')));
create index shipping_zone_areas_zone_idx on public.shipping_zone_areas (zone_id);
