import "server-only";
import { leer } from "@/lib/admin";
import type { clienteSesion } from "@/lib/supabase/server";
import { paraCampoFecha, paraCampoPesos } from "@/lib/validacion-panel";

type Db = Awaited<ReturnType<typeof clienteSesion>>;
const CAMPOS = `id, slug, name, type, category_id, description, warranty, itbis_rate, is_featured, is_active, is_example, brands(name), wholesale_rules(min_quantity, sale_unit, units_per_box),
  product_images(id, variant_id, storage_path, alt, sort_order),
  product_variants(id, sku, barcode, name, price_cents, offer_cents, offer_starts_at, offer_ends_at, weight_grams, length_cm, width_cm, height_cm, is_active, sort_order, variant_costs(cost_cents), price_tiers(min_quantity, price_cents),
    bundle_items!bundle_items_bundle_variant_id_fkey(quantity, component:product_variants!bundle_items_component_variant_id_fkey(sku)))` as const;

async function consultar(db: Db, columna: "id" | "slug", valores: string[]) {
  const filas = leer(await db.from("products").select(CAMPOS).in(columna, valores));
  return filas.map((p) => ({
    id: p.id, slug: p.slug, nombre: p.name, tipo: p.type, categoria: p.category_id, marca: p.brands?.name ?? "", descripcion: p.description, garantia: p.warranty, itbis: Math.round(p.itbis_rate * 10000) / 100,
    destacado: p.is_featured, activo: p.is_active, ejemplo: p.is_example, minimo: p.wholesale_rules?.min_quantity ?? 1, porCaja: p.wholesale_rules?.sale_unit === "caja" ? p.wholesale_rules.units_per_box : null,
    fotos: p.product_images.toSorted((a, b) => a.sort_order - b.sort_order),
    variantes: p.product_variants.toSorted((a, b) => a.sort_order - b.sort_order).map((v) => ({
      id: v.id, sku: v.sku, codigo: v.barcode ?? "", nombre: v.name, precio: paraCampoPesos(v.price_cents), oferta: paraCampoPesos(v.offer_cents), ofertaDesde: paraCampoFecha(v.offer_starts_at), ofertaHasta: paraCampoFecha(v.offer_ends_at),
      costo: paraCampoPesos(v.variant_costs?.cost_cents), peso: v.weight_grams, largo: v.length_cm, ancho: v.width_cm, alto: v.height_cm, activa: v.is_active,
      escalas: v.price_tiers.toSorted((a, b) => a.min_quantity - b.min_quantity).map((e) => ({ desde: e.min_quantity, precio: paraCampoPesos(e.price_cents) })),
      piezas: v.bundle_items.map((b) => ({ sku: b.component?.sku ?? "", cantidad: b.quantity })),
    })),
  }));
}
export const productoPanel = async (db: Db, id: string) => (await consultar(db, "id", [id]))[0] ?? null;
export type ProductoPanel = NonNullable<Awaited<ReturnType<typeof productoPanel>>>;
/** En tandas: una dirección demasiado larga la rechaza la API. */
export async function productosPorSlug(db: Db, slugs: string[]) {
  const todos: ProductoPanel[] = [];
  for (let i = 0; i < slugs.length; i += 60) todos.push(...(await consultar(db, "slug", slugs.slice(i, i + 60))));
  return new Map(todos.map((p) => [p.slug, p]));
}
