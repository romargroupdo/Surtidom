-- Surtidom: base, personas, catalogo y precios privados.
-- Dinero siempre en centavos (bigint). Existencia siempre en unidades.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- "private" no se expone en la API: ahi viven los ayudantes de permisos.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public;

-- Nada se expone por defecto; cada permiso se otorga en la migracion de seguridad.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create type public.staff_role as enum ('admin', 'almacen', 'repartidor');
create type public.business_status as enum ('pendiente', 'aprobado', 'rechazado', 'suspendido');
create type public.product_type as enum ('simple', 'combo');
create type public.sale_unit as enum ('unidad', 'caja');

create domain public.telefono_rd as text check (value ~ '^(809|829|849)[0-9]{7}$');
create domain public.centavos as bigint check (value >= 0);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- Territorio ----------
create table public.provinces (
  code text primary key,
  name text not null unique
);
create table public.municipalities (
  code text primary key,
  province_code text not null references public.provinces,
  name text not null,
  unique (province_code, name),
  unique (code, province_code)
);

-- ---------- Almacenes (los necesita el equipo) ----------
create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers,
  name text not null unique,
  province_code text not null references public.provinces,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index warehouses_un_principal on public.warehouses (seller_id) where is_primary;

-- ---------- Personas ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone public.telefono_rd,
  cod_blocked boolean not null default false,
  rejected_deliveries integer not null default 0 check (rejected_deliveries >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.staff_members (
  user_id uuid primary key references auth.users on delete cascade,
  role public.staff_role not null,
  warehouse_id uuid references public.warehouses,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  tax_id text not null check (tax_id ~ '^([0-9]{9}|[0-9]{11})$'),
  phone public.telefono_rd not null,
  address text not null check (char_length(address) between 5 and 300),
  business_type text not null check (char_length(business_type) between 2 and 80),
  status public.business_status not null default 'pendiente',
  review_note text,
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index businesses_status_idx on public.businesses (status);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  label text not null default 'Casa' check (char_length(label) between 1 and 40),
  province_code text not null references public.provinces,
  municipality_code text not null,
  sector text not null check (char_length(sector) between 2 and 80),
  street text not null check (char_length(street) between 2 and 120),
  house_number text not null check (char_length(house_number) between 1 and 40),
  reference text not null check (char_length(reference) between 3 and 300),
  phone public.telefono_rd not null,
  latitude numeric(9,6) check (latitude between 17 and 20.5),
  longitude numeric(9,6) check (longitude between -72.5 and -68),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (municipality_code, province_code) references public.municipalities (code, province_code),
  check ((latitude is null) = (longitude is null))
);
create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_una_principal on public.addresses (user_id) where is_default;

-- ---------- Catalogo ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  icon text not null default 'package',
  sort_order integer not null default 0,
  is_active boolean not null default true
);
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers,
  category_id uuid not null references public.categories,
  brand_id uuid references public.brands,
  name text not null check (char_length(name) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  warranty text not null default '',
  itbis_rate numeric(5,4) not null default 0.18 check (itbis_rate between 0 and 1),
  type public.product_type not null default 'simple',
  is_featured boolean not null default false,
  is_active boolean not null default false,
  is_example boolean not null default false,
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id) where is_active;
create index products_search_idx on public.products using gin (search_text extensions.gin_trgm_ops);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  sku text not null unique,
  barcode text unique,
  name text not null default 'Única',
  attributes jsonb not null default '{}',
  price_cents public.centavos not null check (price_cents > 0),
  offer_cents public.centavos,
  offer_starts_at timestamptz,
  offer_ends_at timestamptz,
  weight_grams integer not null default 0 check (weight_grams >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (offer_cents is null or (offer_cents > 0 and offer_cents < price_cents)),
  check (offer_starts_at is null or offer_ends_at is null or offer_starts_at < offer_ends_at)
);
create index product_variants_product_idx on public.product_variants (product_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  variant_id uuid references public.product_variants on delete set null,
  storage_path text not null,
  alt text not null default '',
  sort_order integer not null default 0
);
create index product_images_product_idx on public.product_images (product_id);

create table public.bundle_items (
  bundle_variant_id uuid not null references public.product_variants on delete cascade,
  component_variant_id uuid not null references public.product_variants,
  quantity integer not null check (quantity > 0),
  primary key (bundle_variant_id, component_variant_id),
  check (bundle_variant_id <> component_variant_id)
);

create table public.favorites (
  user_id uuid not null references auth.users on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ---------- Precios privados: nunca en tablas publicas ----------
create table public.variant_costs (
  variant_id uuid primary key references public.product_variants on delete cascade,
  cost_cents public.centavos not null,
  updated_at timestamptz not null default now()
);
create table public.wholesale_rules (
  product_id uuid primary key references public.products on delete cascade,
  min_quantity integer not null default 1 check (min_quantity > 0),
  sale_unit public.sale_unit not null default 'unidad',
  units_per_box integer check (units_per_box > 0),
  check (sale_unit = 'unidad' or units_per_box is not null)
);
create table public.price_tiers (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants on delete cascade,
  min_quantity integer not null check (min_quantity > 0),
  max_quantity integer check (max_quantity >= min_quantity),
  price_cents public.centavos not null check (price_cents > 0),
  constraint price_tiers_sin_solape exclude using gist (
    variant_id with =, int4range(min_quantity, max_quantity, '[]') with &&
  )
);
create table public.business_prices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  variant_id uuid not null references public.product_variants on delete cascade,
  price_cents public.centavos not null check (price_cents > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at > starts_at),
  constraint business_prices_sin_solape exclude using gist (
    business_id with =, variant_id with =, tstzrange(starts_at, ends_at) with &&
  )
);
