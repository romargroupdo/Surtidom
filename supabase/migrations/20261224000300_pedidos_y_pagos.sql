-- Carrito, pedidos, pagos, promociones y tablas de sistema.
create type public.order_status as enum (
  'pago_pendiente', 'recibido', 'confirmado', 'preparando', 'despachado',
  'en_camino', 'intento_fallido', 'entregado', 'cancelado', 'devuelto');
create type public.price_kind as enum ('detalle', 'mayor');
create type public.price_rule as enum ('detalle', 'oferta', 'escala', 'especial');
create type public.payment_status as enum ('pendiente', 'en_revision', 'aprobado', 'rechazado', 'reembolsado');
create type public.proof_status as enum ('en_revision', 'aprobado', 'rechazado');
create type public.return_status as enum ('solicitada', 'recibida', 'apta', 'no_apta', 'rechazada');
create type public.coupon_type as enum ('porcentaje', 'monto', 'envio_gratis');
create type public.fiscal_status as enum ('no_emitido', 'en_proceso', 'emitido', 'error');

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  updated_at timestamptz not null default now()
);
create table public.cart_items (
  cart_id uuid not null references public.carts on delete cascade,
  variant_id uuid not null references public.product_variants on delete cascade,
  quantity integer not null check (quantity between 1 and 100000),
  primary key (cart_id, variant_id)
);

create sequence public.order_number_seq start 1001;
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('SD-' || nextval('public.order_number_seq')),
  idempotency_key uuid not null unique,
  user_id uuid references auth.users on delete set null,
  business_id uuid references public.businesses on delete set null,
  guest_token_hash text,
  price_kind public.price_kind not null default 'detalle',
  status public.order_status not null,
  contact_name text not null,
  contact_phone public.telefono_rd not null,
  province_code text not null references public.provinces,
  municipality_code text not null references public.municipalities,
  sector text not null,
  street text not null,
  house_number text not null,
  reference text not null,
  latitude numeric(9,6),
  longitude numeric(9,6),
  zone_id uuid references public.shipping_zones on delete set null,
  shipping_method public.shipping_method not null,
  warehouse_id uuid not null references public.warehouses,
  courier_id uuid references public.staff_members (user_id) on delete set null,
  needs_transfer boolean not null default false,
  subtotal_cents public.centavos not null,
  discount_cents public.centavos not null default 0,
  shipping_cents public.centavos not null,
  itbis_cents public.centavos not null,
  total_cents public.centavos not null,
  payment_due_at timestamptz,
  fiscal_requested text check (fiscal_requested in ('consumo', 'credito_fiscal', 'regimen_especial', 'gubernamental')),
  fiscal_tax_id text check (fiscal_tax_id ~ '^([0-9]{9}|[0-9]{11})$'),
  fiscal_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_cents <= subtotal_cents),
  check (total_cents = subtotal_cents - discount_cents + shipping_cents),
  check (itbis_cents <= total_cents),
  check (user_id is not null or guest_token_hash is not null or status in ('entregado', 'cancelado', 'devuelto'))
);
alter sequence public.order_number_seq owned by public.orders.number;
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_courier_idx on public.orders (courier_id) where courier_id is not null;
create index orders_due_idx on public.orders (payment_due_at) where status = 'pago_pendiente';

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  variant_id uuid references public.product_variants on delete set null,
  product_name text not null,
  variant_name text not null,
  sku text not null,
  quantity integer not null check (quantity > 0),
  unit_price_cents public.centavos not null,
  price_rule public.price_rule not null,
  itbis_rate numeric(5,4) not null check (itbis_rate between 0 and 1),
  itbis_cents public.centavos not null,
  line_total_cents public.centavos not null,
  check (line_total_cents = unit_price_cents * quantity)
);
create index order_items_order_idx on public.order_items (order_id);
-- Separada porque el cliente si lee order_items.
create table public.order_item_costs (
  order_item_id uuid primary key references public.order_items on delete cascade,
  unit_cost_cents public.centavos not null
);
create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid references auth.users on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders on delete cascade,
  carrier_name text,
  tracking_number text,
  tracking_url text check (tracking_url ~ '^https://'),
  received_by text,
  proof_path text,
  failure_reason text,
  last_latitude numeric(9,6),
  last_longitude numeric(9,6),
  last_location_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.shipment_costs (
  shipment_id uuid primary key references public.shipments on delete cascade,
  cost_cents public.centavos not null
);
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  order_item_id uuid not null references public.order_items on delete cascade,
  quantity integer not null check (quantity > 0),
  reason text not null,
  status public.return_status not null default 'solicitada',
  restocked_by uuid references auth.users on delete set null,
  restocked_at timestamptz,
  created_at timestamptz not null default now()
);
create index returns_order_idx on public.returns (order_id);

-- Reservas, traslados e historial de inventario
create table public.stock_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  order_item_id uuid not null references public.order_items on delete cascade,
  warehouse_id uuid not null references public.warehouses,
  variant_id uuid not null references public.product_variants,
  quantity integer not null check (quantity > 0),
  status public.reservation_status not null default 'activa',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index stock_reservations_order_idx on public.stock_reservations (order_id);
create index stock_reservations_activas_idx on public.stock_reservations (variant_id, warehouse_id) where status = 'activa';
create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  from_warehouse_id uuid not null references public.warehouses,
  to_warehouse_id uuid not null references public.warehouses,
  order_id uuid references public.orders on delete set null,
  status public.transfer_status not null default 'pendiente',
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  received_at timestamptz,
  check (from_warehouse_id <> to_warehouse_id)
);
create table public.stock_transfer_items (
  transfer_id uuid not null references public.stock_transfers on delete cascade,
  variant_id uuid not null references public.product_variants,
  quantity integer not null check (quantity > 0),
  primary key (transfer_id, variant_id)
);
create table public.inventory_movements (
  id bigint generated always as identity primary key,
  warehouse_id uuid not null references public.warehouses,
  variant_id uuid not null references public.product_variants,
  type public.movement_type not null,
  quantity integer not null check (quantity <> 0),
  reason text,
  order_id uuid references public.orders on delete set null,
  transfer_id uuid references public.stock_transfers on delete set null,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check (type <> 'ajuste' or char_length(trim(reason)) >= 3)
);
create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);

-- Pagos
create table public.payment_methods (
  code text primary key,
  name text not null,
  description text not null default '',
  max_amount_cents public.centavos,
  is_active boolean not null default false,
  is_configured boolean not null default false,
  sort_order integer not null default 0,
  check (is_configured or not is_active)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  method_code text not null references public.payment_methods,
  amount_cents public.centavos not null,
  status public.payment_status not null default 'pendiente',
  provider_reference text,
  approved_by uuid references auth.users on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
create table public.payment_fees (
  payment_id uuid primary key references public.payments on delete cascade,
  fee_cents public.centavos not null
);
create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments on delete cascade,
  storage_path text not null unique,
  status public.proof_status not null default 'en_revision',
  rejection_reason text,
  created_at timestamptz not null default now()
);
create index payment_proofs_payment_idx on public.payment_proofs (payment_id);

-- Promocion y contenido
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and char_length(code) between 3 and 30),
  type public.coupon_type not null,
  value integer not null default 0 check (value >= 0),
  min_subtotal_cents public.centavos not null default 0,
  max_uses integer check (max_uses > 0),
  max_uses_per_customer integer not null default 1 check (max_uses_per_customer > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at > starts_at),
  is_active boolean not null default true,
  check (type <> 'porcentaje' or value between 1 and 100)
);
create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons,
  order_id uuid not null unique references public.orders on delete cascade,
  user_id uuid references auth.users on delete set null,
  phone public.telefono_rd not null,
  created_at timestamptz not null default now()
);
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id, phone);
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  button_label text not null default '',
  link text not null default '/' check (link ~ '^(/([^/\\]|$)|https://)'),
  image_path text,
  tone text not null default 'amarillo' check (tone in ('amarillo', 'negro')),
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  is_example boolean not null default false
);
create table public.store_settings (
  key text primary key,
  value jsonb not null,
  label text not null,
  is_public boolean not null default false,
  is_example boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.help_pages (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  content text not null,
  is_draft boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Sistema
create table public.fiscal_documents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  requested_type text not null,
  provider text,
  provider_reference text,
  status public.fiscal_status not null default 'no_emitido',
  created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders on delete cascade,
  channel text not null check (channel in ('whatsapp_enlace', 'whatsapp_api', 'correo')),
  template text not null,
  status text not null default 'pendiente' check (status in ('pendiente', 'enviada', 'error')),
  created_at timestamptz not null default now()
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  row_id text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_tabla_idx on public.audit_log (table_name, row_id, created_at desc);
create table public.rate_limits (
  action text not null,
  key_hash text not null,
  window_start timestamptz not null default now(),
  attempts integer not null default 1,
  primary key (action, key_hash)
);
