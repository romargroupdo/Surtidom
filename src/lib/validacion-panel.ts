import { z } from "zod";
import { telefonoRD } from "@/lib/validacion";

/** Campos vacíos de un formulario o de un CSV cuentan como "sin dato". */
export const vacio = <T extends z.ZodType>(esquema: T) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v), esquema.optional());
export const texto = (min: number, max: number, mensaje: string) => z.string(mensaje).trim().min(min, mensaje).max(max, `Máximo ${max} caracteres`);
/** "1,250.50" -> 125050. No acepta más de dos decimales ni formatos dudosos como "1.250,50". */
export const pesos = (mensaje = "Escribe un monto válido, como 1,250") =>
  z.preprocess((v) => (typeof v === "string" ? v.replace(/RD\$|\s/gi, "") : v), z.string(mensaje).regex(/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/, mensaje)
    .transform((v) => Math.round(Number(v.replaceAll(",", "")) * 100)).refine((n) => n <= 1_000_000_000, "El monto es demasiado alto"));
export const precio = (mensaje?: string) => pesos(mensaje).refine((n) => n > 0, "El monto debe ser mayor que cero");
export const entero = (min: number, max: number, mensaje: string) =>
  z.preprocess((v) => (typeof v === "string" && /^-?\d+$/.test(v.trim()) ? Number(v) : v), z.number(mensaje).int(mensaje).min(min, mensaje).max(max, mensaje));
export const casilla = z.preprocess((v) => v === "on" || v === true || v === "true", z.boolean());
/** La hora de un campo datetime-local es la de Santo Domingo (UTC-4, sin horario de verano). */
export const fecha = vacio(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "La fecha no es válida").transform((v) => new Date(`${v}:00-04:00`).toISOString()));
export const paraCampoFecha = (iso: string | null | undefined) => (iso ? new Date(Date.parse(iso) - 4 * 3_600_000).toISOString().slice(0, 16) : "");
export const paraCampoPesos = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2).replace(/\.00$/, ""));
export const aSlug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
export const enlaceInterno = z.string().trim().regex(/^(\/([^/\\]|$)|https:\/\/)/, "Empieza con / o con https://");
const id = z.uuid("Vuelve a cargar la página");

const medida = vacio(z.preprocess((v) => (typeof v === "string" ? Number(v.trim().replace(",", ".")) : v), z.number("Escribe la medida en centímetros").gt(0, "Escribe la medida en centímetros").max(300, "Cada lado puede medir hasta 300 cm")));
const variante = z.object({
  id: id.nullish(),
  sku: texto(1, 60, "Escribe el SKU"),
  codigo: vacio(z.string().trim().max(60)),
  nombre: texto(1, 80, "Escribe el nombre de la variante"),
  precio: precio("Escribe el precio al detalle"),
  oferta: vacio(precio()),
  ofertaDesde: fecha,
  ofertaHasta: fecha,
  costo: vacio(pesos()),
  peso: entero(0, 1_000_000, "Escribe el peso en gramos"),
  largo: medida, ancho: medida, alto: medida,
  activa: casilla,
  escalas: z.array(z.object({ desde: entero(1, 1_000_000, "Escribe desde cuántas unidades"), precio: precio("Escribe el precio de la escala") })).max(10),
  piezas: z.array(z.object({ sku: texto(1, 60, "Escribe el SKU de la pieza"), cantidad: entero(1, 1000, "Escribe cuántas piezas lleva") })).max(20),
}).superRefine((v, c) => {
  const mal = (message: string) => c.addIssue({ code: "custom", message });
  if (![0, 3].includes([v.largo, v.ancho, v.alto].filter((x) => x !== undefined).length)) mal("Escribe las tres medidas del paquete o deja las tres vacías");
  if (v.oferta !== undefined && v.oferta >= v.precio) mal("La oferta debe ser menor que el precio al detalle");
  if (v.ofertaDesde && v.ofertaHasta && v.ofertaDesde >= v.ofertaHasta) mal("La oferta termina antes de empezar");
  const orden = v.escalas.toSorted((a, b) => a.desde - b.desde);
  orden.forEach((e, i) => {
    if (i && e.desde === orden[i - 1].desde) mal("Hay dos escalas que empiezan en la misma cantidad");
    if (e.precio > v.precio) mal("Una escala cuesta más que el precio al detalle");
  });
});
export const esquemaProducto = z.object({
  id: id.nullish(),
  tipo: z.enum(["simple", "combo"]),
  nombre: texto(2, 160, "Escribe el nombre del producto"),
  categoria: z.uuid("Elige la categoría"),
  marca: vacio(z.string().trim().max(60)),
  descripcion: z.string().trim().max(4000).default(""),
  garantia: z.string().trim().max(200).default(""),
  itbis: z.preprocess((v) => (typeof v === "string" && v.trim() ? Number(v) : v), z.number("Escribe el ITBIS en porcentaje").min(0).max(100)),
  destacado: casilla,
  activo: casilla,
  minimo: entero(1, 1_000_000, "Escribe el mínimo al por mayor"),
  porCaja: vacio(entero(2, 100_000, "Una caja lleva 2 unidades o más")),
  variantes: z.array(variante).min(1, "Agrega al menos una variante").max(60),
}).superRefine((p, c) => {
  if (new Set(p.variantes.map((v) => v.sku)).size < p.variantes.length) c.addIssue({ code: "custom", message: "Hay dos variantes con el mismo SKU" });
  if (p.tipo === "combo" && p.variantes.some((v) => !v.piezas.length)) c.addIssue({ code: "custom", message: "Un combo necesita al menos una pieza" });
});
export type ProductoValido = z.infer<typeof esquemaProducto>;

/** Lo que espera save_product (SQL). El final de cada escala sale del inicio de la siguiente. */
export const aFilaProducto = (p: ProductoValido, slug: string, conMedidas = true) => ({
  id: p.id ?? null, type: p.tipo, name: p.nombre, slug, category_id: p.categoria, brand: p.marca ?? null, description: p.descripcion, warranty: p.garantia,
  itbis_rate: p.itbis / 100, is_featured: p.destacado, is_active: p.activo, min_quantity: p.minimo, sale_unit: p.porCaja ? "caja" : "unidad", units_per_box: p.porCaja ?? null,
  variants: p.variantes.map((v) => {
    const orden = v.escalas.toSorted((a, b) => a.desde - b.desde);
    return {
      id: v.id ?? null, sku: v.sku, barcode: v.codigo ?? null, name: v.nombre, price_cents: v.precio, offer_cents: v.oferta ?? null, offer_starts_at: v.ofertaDesde ?? null,
      offer_ends_at: v.ofertaHasta ?? null, cost_cents: v.costo ?? null, weight_grams: v.peso, ...(conMedidas && { length_cm: v.largo ?? null, width_cm: v.ancho ?? null, height_cm: v.alto ?? null }), is_active: v.activa,
      tiers: orden.map((e, i) => ({ min: e.desde, max: orden[i + 1] ? orden[i + 1].desde - 1 : null, price_cents: e.precio })),
      components: v.piezas.map((x) => ({ sku: x.sku, quantity: x.cantidad })),
    };
  }),
});

export const esquemaZona = z.object({
  id: id.nullish(),
  nombre: texto(2, 80, "Escribe el nombre de la zona"),
  costo: pesos("Escribe el costo de envío"),
  min: entero(0, 60, "Escribe los días mínimos"),
  max: entero(0, 60, "Escribe los días máximos"),
  metodo: z.enum(["motorista", "moto_app", "paqueteria"], "Elige el método"),
  gratisDesde: vacio(pesos()),
  alRecibir: casilla,
  pesoIncluido: vacio(entero(0, 10_000_000, "Escribe el peso en gramos")),
  kiloExtra: vacio(pesos()),
  almacen: vacio(id),
  activa: casilla,
  areas: z.array(z.object({ municipio: z.string().regex(/^DO\d{6}$/), sector: z.string().trim().max(80) })).max(400),
}).superRefine((z0, c) => {
  if (z0.max < z0.min) c.addIssue({ code: "custom", message: "Los días máximos no pueden ser menos que los mínimos" });
  if (z0.kiloExtra && z0.pesoIncluido === undefined) c.addIssue({ code: "custom", message: "Indica cuánto peso incluye la tarifa para cobrar el kilo extra" });
  if (z0.activa && !z0.areas.length) c.addIssue({ code: "custom", message: "Agrega al menos un municipio" });
});
export const esquemaCuentas = z.array(z.object({
  banco: texto(2, 60, "Escribe el banco"), tipo: texto(2, 40, "Escribe el tipo de cuenta"), numero: texto(4, 40, "Escribe el número de cuenta"), titular: texto(2, 120, "Escribe el titular"),
})).min(1, "Agrega al menos una cuenta").max(5);
export { id as esquemaId, telefonoRD };
