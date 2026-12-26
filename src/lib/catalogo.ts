import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { POR_PAGINA, type Filtros } from "@/lib/filtros";
import { ajustesTienda } from "@/lib/juyendo";
import type { PreciosMayor } from "@/lib/precios";
import { clientePublico, clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

/* ---------- Público: se guarda en caché y nunca lleva precios al por mayor ---------- */

type Respuesta<T> = { data: T; error: { message: string } | null };
function leer<T>({ data, error }: Respuesta<T>, que: string): NonNullable<T> {
  if (error || data == null) throw new Error(`No se pudo leer: ${que}`, { cause: error });
  return data;
}

export async function categorias() {
  "use cache";
  cacheLife("minutes");
  cacheTag("categorias", "productos");
  const filas = leer(await clientePublico().from("categories").select("name, slug, icon, products(id)").eq("products.is_active", true).limit(1, { referencedTable: "products" }).order("sort_order").order("name"), "categorías");
  return filas.map(({ products, ...c }) => ({ ...c, vacia: products.length === 0 }));
}
/** Las que se muestran: sin productos no llevan a nada. */
export const categoriasConProductos = async () => (await categorias()).filter((c) => !c.vacia);

export async function paginasAyuda() {
  "use cache";
  cacheLife("minutes");
  cacheTag("ayuda");
  return leer(await clientePublico().from("help_pages").select("slug, title, content, is_draft").order("sort_order"), "ayuda");
}

export async function banners() {
  "use cache";
  cacheLife("minutes");
  cacheTag("banners");
  return leer(
    await clientePublico().from("banners").select("id, title, body, button_label, link, image_path, tone, is_example").order("sort_order"),
    "banners",
  );
}

export async function marcas() {
  "use cache";
  cacheLife("minutes");
  cacheTag("productos");
  return leer(await clientePublico().from("brands").select("name, slug").order("name"), "marcas");
}

export type TarjetaProducto = {
  id: string; slug: string; nombre: string; marca: string; imagen: string | null; alt: string;
  vigente: number; detalle: number; variosPrecios: boolean; existencia: Existencia; nuevo: boolean; ejemplo: boolean;
};
export type Existencia = "disponible" | "pocas" | "agotado";

type Fila = Database["public"]["CompositeTypes"]["tarjeta_producto"];
const aTarjeta = (p: Fila): TarjetaProducto => ({
  id: p.id!, slug: p.slug!, nombre: p.name!, marca: p.brand ?? "", imagen: p.image_path, alt: p.image_alt || p.name!,
  vigente: p.retail_cents!, detalle: p.price_cents!, variosPrecios: p.varios_precios!, existencia: p.stock as Existencia,
  nuevo: p.es_nuevo!, ejemplo: p.is_example!,
});

export async function tarjetasPorId(ids: string[]): Promise<TarjetaProducto[]> {
  if (!ids.length) return [];
  return leer(await clientePublico().rpc("tarjetas_por_id", { p_ids: ids }), "productos").map(aTarjeta);
}

export async function buscar(f: Partial<Filtros> & { categoria?: string; limite?: number }): Promise<{ productos: TarjetaProducto[]; total: number }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("productos");
  // Solo símbolos, como "%": no hay nada que buscar.
  if (f.q && !/[\p{L}\p{N}]/u.test(f.q)) return { productos: [], total: 0 };
  const limite = f.limite ?? POR_PAGINA;
  const filas = leer(
    await clientePublico().rpc("buscar_productos", {
      p_texto: f.q || undefined,
      p_categoria: f.categoria,
      p_marcas: f.marcas?.length ? f.marcas : undefined,
      p_min: f.min != null ? f.min * 100 : undefined,
      p_max: f.max != null ? f.max * 100 : undefined,
      p_disponibles: f.disponibles,
      p_solo: f.solo ?? undefined,
      p_orden: f.orden,
      p_limite: limite,
      p_desde: ((f.pagina ?? 1) - 1) * limite,
    }),
    "productos",
  );
  return {
    total: Number(filas[0]?.total ?? 0),
    productos: filas.map(aTarjeta),
  };
}

export async function producto(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("productos");
  const db = clientePublico();
  const { data: p, error } = await db
    .from("products")
    .select("id, name, slug, description, warranty, is_example, brands(name), categories(name, slug), product_images(id, variant_id, storage_path, alt, sort_order)")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error("No se pudo leer el producto", { cause: error });
  if (!p) return null;
  const variantes = leer(await db.rpc("variantes_publicas", { p_product: p.id }), "variantes").map((v) => ({
    id: v.id!, nombre: v.name!, sku: v.sku!, detalle: v.price_cents!, vigente: v.retail_cents!, existencia: v.stock as Existencia,
  }));
  if (!variantes.length) return null;
  const incluye = leer(
    await db
      .from("bundle_items")
      .select("quantity, component:product_variants!bundle_items_component_variant_id_fkey(id, name, products(name, slug))")
      .in("bundle_variant_id", variantes.map((v) => v.id)),
    "combo",
  );
  return {
    id: p.id, slug: p.slug, nombre: p.name, descripcion: p.description, garantia: p.warranty, ejemplo: p.is_example,
    marca: p.brands?.name ?? "", categoria: p.categories,
    imagenes: p.product_images.sort((a, b) => a.sort_order - b.sort_order).map((i) => ({ id: i.id, varianteId: i.variant_id, ruta: i.storage_path, alt: i.alt || p.name })),
    variantes,
    incluye: incluye.flatMap((i) => (i.component?.products ? [{ cantidad: i.quantity, nombre: i.component.products.name, slug: i.component.products.slug, variante: i.component.name }] : [])),
  };
}
export type Producto = NonNullable<Awaited<ReturnType<typeof producto>>>;

export async function slugsPublicables() {
  "use cache";
  cacheLife("hours");
  cacheTag("productos");
  return leer(await clientePublico().from("products").select("slug, updated_at").eq("is_active", true).eq("is_example", false), "sitemap");
}

/** Municipios con la zona que los cubre, para estimar la entrega antes de comprar. */
export async function cobertura() {
  "use cache";
  cacheLife("minutes");
  cacheTag("zonas");
  const db = clientePublico(), juyendo = await ajustesTienda();
  const [p, m, z, a] = await Promise.all([
    db.from("provinces").select("code, name").order("name"),
    db.from("municipalities").select("code, name, province_code").order("name"),
    db.from("shipping_zones").select("id, cost_cents, min_days, max_days, free_from_cents, allows_cod").eq("is_active", true),
    db.from("shipping_zone_areas").select("zone_id, municipality_code, sector"),
  ]);
  const zonas = new Map(leer(z, "zonas").map((x) => [x.id, x]));
  const areas = leer(a, "zonas");
  const municipios = leer(m, "municipios").map((x) => {
    // Juyendo entrega en todo el país; el costo depende del paquete y sale al calcular.
    if (juyendo) return { codigo: x.code, nombre: x.name, provincia: x.province_code, porSector: false, sectores: [], zona: { costo: null, min: juyendo.min, max: juyendo.max, gratisDesde: juyendo.gratisDesde ?? null, alRecibir: false } };
    const suyas = areas.filter((y) => y.municipality_code === x.code && zonas.has(y.zone_id));
    const general = suyas.find((y) => !y.sector);
    const zona = general && zonas.get(general.zone_id);
    return {
      codigo: x.code, nombre: x.name, provincia: x.province_code,
      porSector: suyas.some((y) => y.sector),
      sectores: suyas.flatMap((y) => (y.sector ? [y.sector] : [])),
      zona: zona ? { costo: zona.cost_cents, min: zona.min_days, max: zona.max_days, gratisDesde: zona.free_from_cents, alRecibir: zona.allows_cod } : null,
    };
  });
  return leer(p, "provincias").map((x) => ({ codigo: x.code, nombre: x.name, municipios: municipios.filter((y) => y.provincia === x.code) }));
}
export type Cobertura = Awaited<ReturnType<typeof cobertura>>;

/** null mientras el número siga siendo de EJEMPLO, para no mandar clientes a un número ajeno. */
export async function whatsappTienda(): Promise<string | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("ajustes");
  const { data } = await clientePublico().from("store_settings").select("value, is_example").eq("key", "whatsapp").maybeSingle();
  return data && !data.is_example && typeof data.value === "string" ? data.value.replace(/\D/g, "") : null;
}

/* ---------- Según la sesión: nunca en la caché compartida ---------- */

export type DatosMayor = { minimoPedido: number; porVariante: Record<string, PreciosMayor> };

/** Escalas y precio especial. null para visitantes, personas y negocios sin aprobar; RLS lo garantiza también. */
export const datosMayor = (productoId: string, varianteIds: string[]) => datosMayorDe(new Map(varianteIds.map((id) => [id, productoId])));

/** Lo mismo para varios productos a la vez. Recibe variante -> producto. */
export async function datosMayorDe(productoDe: Map<string, string>): Promise<DatosMayor | null> {
  const varianteIds = [...productoDe.keys()];
  const usuario = await usuarioActual();
  if (usuario?.negocio?.status !== "aprobado") return null;
  const db = await clienteSesion();
  const [regla, escalas, especiales, minimo] = await Promise.all([
    db.from("wholesale_rules").select("product_id, min_quantity, sale_unit, units_per_box").in("product_id", [...new Set(productoDe.values())]),
    db.from("price_tiers").select("variant_id, min_quantity, max_quantity, price_cents").in("variant_id", varianteIds).order("min_quantity"),
    db.from("business_prices").select("variant_id, price_cents, starts_at, ends_at").in("variant_id", varianteIds),
    clienteSecreto().from("store_settings").select("value").eq("key", "minimo_mayor_centavos").maybeSingle(),
  ]);
  const error = regla.error ?? escalas.error ?? especiales.error ?? minimo.error;
  if (error) throw new Error("No se pudieron leer los precios al por mayor", { cause: error });
  const ahora = Date.now();
  const especial = new Map(
    especiales.data!.filter((e) => Date.parse(e.starts_at) <= ahora && (!e.ends_at || Date.parse(e.ends_at) > ahora)).map((e) => [e.variant_id, e.price_cents]),
  );
  const reglas = new Map(regla.data!.map((r) => [r.product_id, r]));
  const reglaDe = (id: string) => reglas.get(productoDe.get(id)!);
  return {
    minimoPedido: Number(minimo.data?.value ?? 0) || 0,
    porVariante: Object.fromEntries(varianteIds.map((id) => [id, {
      minimo: reglaDe(id)?.min_quantity ?? 1,
      porCaja: reglaDe(id)?.sale_unit === "caja" ? reglaDe(id)!.units_per_box : null,
      escalas: escalas.data!.filter((e) => e.variant_id === id).map((e) => ({ desde: e.min_quantity, hasta: e.max_quantity, precio: e.price_cents })),
      especial: especial.get(id) ?? null,
    }])),
  };
}

/** Una sola consulta por lista de tarjetas. */
export const mayorDesde = cache(async (idsUnidos: string): Promise<Map<string, number>> => {
  const usuario = await usuarioActual();
  if (usuario?.negocio?.status !== "aprobado") return new Map();
  const { data, error } = await (await clienteSesion()).rpc("precios_mayor_desde", { p_productos: idsUnidos.split(",") });
  if (error) throw new Error("No se pudieron leer los precios al por mayor", { cause: error });
  return new Map(data.map((x) => [x.product_id, x.desde_cents]));
});

export const misFavoritos = cache(async (): Promise<Set<string>> => {
  const usuario = await usuarioActual();
  if (!usuario) return new Set();
  const { data, error } = await (await clienteSesion()).from("favorites").select("product_id").order("created_at", { ascending: false });
  if (error) throw new Error("No se pudieron leer los favoritos", { cause: error });
  return new Set(data.map((f) => f.product_id));
});

/** RLS solo deja ver los métodos activos y configurados. */
export async function metodosPago() {
  "use cache";
  cacheLife("minutes");
  cacheTag("pagos");
  return leer(await clientePublico().from("payment_methods").select("code, name, description").order("sort_order"), "métodos de pago");
}
