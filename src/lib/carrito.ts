import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { usuarioActual, type Usuario } from "@/lib/auth";
import { codificarCarrito, decodificarCarrito, MAX_ARTICULOS, sumar, type ItemCarrito } from "@/lib/carrito-cookie";
import { cobertura, datosMayorDe } from "@/lib/catalogo";
import { dineroCorto } from "@/lib/formato";
import { ajustesTienda, tarifaDeCompra, type Tarifa } from "@/lib/juyendo";
import { armarPaquete, type Bulto } from "@/lib/juyendo-datos";
import { siguienteAhorro, type Regla } from "@/lib/precios";
import { clientePublico, clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import type { Enums, Json } from "@/lib/supabase/types";

const COOKIE = "carrito";
const COOKIE_ENTREGA = "entrega";
type Db = Awaited<ReturnType<typeof clienteSesion>>;

/** "secure" según la conexión real: así también funciona al probar por http en la red local. */
async function opcionesCookie() {
  const https = (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https";
  return { httpOnly: true, sameSite: "lax" as const, secure: https, path: "/", maxAge: 60 * 60 * 24 * 30 };
}

/* ---------- Leer y guardar: cuenta en la base de datos, visitante en su cookie ---------- */

async function leerDe(usuario: Usuario | null): Promise<ItemCarrito[]> {
  if (!usuario) return decodificarCarrito((await cookies()).get(COOKIE)?.value);
  const { data, error } = await (await clienteSesion()).from("cart_items").select("variant_id, quantity"); // RLS: solo el suyo
  if (error) throw new Error("No se pudo leer el carrito", { cause: error });
  return data.map((i) => ({ id: i.variant_id, cantidad: i.quantity }));
}
export const leerCarrito = cache(async () => leerDe(await usuarioActual()));

async function guardarCookie(items: ItemCarrito[]) {
  const jar = await cookies();
  if (items.length) jar.set(COOKIE, codificarCarrito(items), await opcionesCookie());
  else jar.delete(COOKIE);
}
async function guardarEnCuenta(db: Db, userId: string, items: ItemCarrito[]) {
  const carro = await db.from("carts").upsert({ user_id: userId }, { onConflict: "user_id" }).select("id").single();
  if (carro.error) throw new Error("No se pudo abrir el carrito", { cause: carro.error });
  const { error } = await db.from("cart_items").upsert(items.map((i) => ({ cart_id: carro.data.id, variant_id: i.id, quantity: i.cantidad })));
  if (error) throw new Error("No se pudo guardar el carrito", { cause: error });
}

/** Cantidad 0 lo quita. */
async function fijar(usuario: Usuario | null, items: ItemCarrito[], id: string, cantidad: number) {
  if (!usuario) {
    const otros = items.filter((i) => i.id !== id);
    return guardarCookie(cantidad > 0 ? [...otros, { id, cantidad }] : otros);
  }
  const db = await clienteSesion();
  if (cantidad > 0) return guardarEnCuenta(db, usuario.id, [{ id, cantidad }]);
  const { error } = await db.from("cart_items").delete().eq("variant_id", id); // RLS: solo el suyo
  if (error) throw new Error("No se pudo quitar el artículo", { cause: error });
}
export async function agregarAlCarrito(id: string, cantidad: number): Promise<"ok" | "lleno"> {
  const usuario = await usuarioActual();
  const items = await leerDe(usuario);
  const actual = items.find((i) => i.id === id);
  if (!actual && items.length >= MAX_ARTICULOS) return "lleno";
  await fijar(usuario, items, id, sumar(actual?.cantidad ?? 0, cantidad));
  return "ok";
}
/** Solo cambia lo que ya está en el carrito. */
export async function cambiarCantidad(id: string, cantidad: number) {
  const usuario = await usuarioActual();
  const items = await leerDe(usuario);
  if (items.some((i) => i.id === id)) await fijar(usuario, items, id, cantidad);
}
export const vaciarCookie = async () => void (await cookies()).delete(COOKIE);

/** Al entrar, lo elegido como visitante pasa a la cuenta. Si ya estaba, queda la cantidad mayor. */
export async function pasarCarritoACuenta(db: Db, userId: string) {
  const jar = await cookies();
  const nuevos = decodificarCarrito(jar.get(COOKIE)?.value);
  if (!nuevos.length) return;
  try {
    const [vivos, guardados] = await Promise.all([
      clientePublico().from("product_variants").select("id").in("id", nuevos.map((i) => i.id)),
      db.from("cart_items").select("variant_id, quantity"),
    ]);
    if (vivos.error || guardados.error) throw vivos.error ?? guardados.error;
    const existe = new Set(vivos.data.map((x) => x.id));
    const antes = new Map(guardados.data.map((x) => [x.variant_id, x.quantity]));
    const items = nuevos.filter((i) => existe.has(i.id)).map((i) => ({ id: i.id, cantidad: Math.max(i.cantidad, antes.get(i.id) ?? 0) }));
    if (items.length) await guardarEnCuenta(db, userId, items);
    jar.delete(COOKIE);
  } catch (e) {
    console.error("No se pudo pasar el carrito a la cuenta", e); // no impide entrar; la cookie se conserva
  }
}

export async function guardarMunicipio(codigo: string) {
  (await cookies()).set(COOKIE_ENTREGA, codigo, await opcionesCookie());
}
export async function municipioElegido(): Promise<string> {
  const v = (await cookies()).get(COOKIE_ENTREGA)?.value;
  return (await cobertura()).some((p) => p.municipios.some((m) => m.codigo === v)) ? v! : "";
}

/* ---------- Cotizar: todos los montos salen de la base de datos ---------- */

export type Cotizacion = {
  lineas: Record<string, { precio: number; regla: Regla; total: number }>;
  subtotal: number; descuento: number; envio: number; recargoPeso: number; itbis: number; total: number;
  alMayor: boolean; faltaMayor: number;
  zona: { metodo: Enums<"shipping_method">; min: number; max: number; costo: number; gratisDesde: number | null; gratis: boolean } | null;
  /** Desglose de Juyendo y el paquete estimado. null si la tienda cobra por zonas o aún no hay dirección. */
  juyendo: (Tarifa & { paquete: Bulto }) | null;
  /** Juyendo no pudo dar un precio para esta compra. */
  sinTarifa: boolean;
  cupon: { codigo: string; error: string | null } | null;
  /** null si se puede pagar al recibir; si no, el motivo. */
  sinPagoAlRecibir: string | null;
  /** Artículos que no alcanzan y lo máximo que se puede pedir. */
  faltantes: Record<string, number>;
};
type Cruda = {
  lines: { variant_id: string; unit_cents: number; rule: Regla; total_cents: number }[];
  subtotal_cents: number; discount_cents: number; shipping_cents: number; weight_extra_cents: number; itbis_cents: number; total_cents: number;
  price_kind: "detalle" | "mayor"; missing_for_wholesale_cents: number;
  zone: { method: Enums<"shipping_method">; min_days: number; max_days: number; cost_cents: number; free_from_cents: number | null; is_free: boolean } | null;
  coupon: { code: string; error: "no_existe" | "mayor" | "minimo" | "agotado" | "usado" | null; min_cents: number | null } | null;
  cod_error: "inactivo" | "zona" | "monto" | "cuenta" | null; cod_max_cents: number | null;
  shortages: { variant_id: string; available: number }[];
};

/** Lo que recibe la base para cobrar el envío con Juyendo. Sale del servidor, nunca del navegador. */
type Transporte = { cents: number; min_days: number; max_days: number; free_from_cents: number | null; detail: Tarifa & { paquete: Bulto } };
export async function cotizarConEnvio(items: ItemCarrito[], usuarioId: string | null, d: { municipio?: string; sector?: string; cupon?: string; telefono?: string } = {}): Promise<{ cotizacion: Cotizacion; transporte: Transporte | null }> {
  const ajustes = d.municipio ? await ajustesTienda() : null;
  const pedir = async (municipio?: string, carrier?: { [k: string]: Json }) => {
    const { data, error } = await clienteSecreto().rpc("checkout_quote", {
      p_items: items.map((i) => ({ variant_id: i.id, quantity: i.cantidad })),
      p_user: usuarioId ?? undefined, p_municipality: municipio, p_sector: d.sector || undefined,
      p_coupon: d.cupon || undefined, p_phone: d.telefono || undefined, p_carrier: carrier,
    });
    if (error) throw new Error("No se pudo calcular el total", { cause: error });
    return data as unknown as Cruda;
  };
  let q = await pedir(ajustes ? undefined : d.municipio || undefined), juyendo: Cotizacion["juyendo"] = null, transporte: Transporte | null = null;
  if (ajustes && q.lines.length) {
    // El seguro va sobre lo que paga el cliente por los artículos, igual que al crear el envío.
    const paquete = armarPaquete(await piezasDe(items), ajustes);
    const tarifa = paquete && await tarifaDeCompra(paquete, Math.max(q.subtotal_cents - q.discount_cents, 100));
    if (paquete && tarifa) {
      juyendo = { ...tarifa, paquete };
      transporte = { cents: tarifa.total, min_days: ajustes.min, max_days: ajustes.max, free_from_cents: ajustes.gratisDesde ?? null, detail: juyendo };
      q = await pedir(d.municipio, transporte);
    }
  }
  const cotizacion: Cotizacion = {
    juyendo, sinTarifa: Boolean(ajustes && q.lines.length && !juyendo),
    lineas: Object.fromEntries(q.lines.map((l) => [l.variant_id, { precio: l.unit_cents, regla: l.rule, total: l.total_cents }])),
    subtotal: q.subtotal_cents, descuento: q.discount_cents, envio: q.shipping_cents, recargoPeso: q.weight_extra_cents,
    itbis: q.itbis_cents, total: q.total_cents, alMayor: q.price_kind === "mayor", faltaMayor: q.missing_for_wholesale_cents,
    zona: q.zone && { metodo: q.zone.method, min: q.zone.min_days, max: q.zone.max_days, costo: q.zone.cost_cents, gratisDesde: q.zone.free_from_cents, gratis: q.zone.is_free },
    cupon: q.coupon && {
      codigo: q.coupon.code,
      error: q.coupon.error && {
        no_existe: "Este cupón no es válido o ya venció.",
        mayor: "Los cupones no aplican a precios al por mayor.",
        minimo: `Este cupón aplica desde ${dineroCorto(q.coupon.min_cents ?? 0)}.`,
        agotado: "Este cupón ya se agotó.",
        usado: "Ya usaste este cupón.",
      }[q.coupon.error],
    },
    sinPagoAlRecibir: q.cod_error && {
      inactivo: "No está disponible por ahora.",
      zona: juyendo ? "Juyendo no cobra al entregar." : "No está disponible en tu zona.",
      monto: `Disponible hasta ${dineroCorto(q.cod_max_cents ?? 0)}.`,
      cuenta: "No está disponible para este pedido.",
    }[q.cod_error],
    faltantes: Object.fromEntries(q.shortages.map((s) => [s.variant_id, s.available])),
  };
  return { cotizacion, transporte };
}
export const cotizar = async (...x: Parameters<typeof cotizarConEnvio>) => (await cotizarConEnvio(...x)).cotizacion;

async function piezasDe(items: ItemCarrito[]) {
  const { data, error } = await clienteSecreto().from("product_variants").select("id, weight_grams, length_cm, width_cm, height_cm").in("id", items.map((i) => i.id));
  if (error) throw new Error("No se pudieron leer las medidas", { cause: error });
  const de = new Map(data.map((v) => [v.id, v]));
  return items.flatMap((i) => { const v = de.get(i.id); return v ? [{ cantidad: i.cantidad, gramos: v.weight_grams, largo: v.length_cm, ancho: v.width_cm, alto: v.height_cm }] : []; });
}

export type LineaCarrito = {
  id: string; cantidad: number; nombre: string; variante: string; slug: string; imagen: string | null;
  precio: number; detalle: number; total: number; regla: Regla;
  /** null si alcanza; si no, lo máximo que se puede pedir. */
  maximo: number | null;
  ahorro: { faltan: number; precio: number } | null;
};

/** El carrito listo para mostrar. null si está vacío. */
export const verCarrito = cache(async () => {
  const [usuario, items] = await Promise.all([usuarioActual(), leerCarrito()]);
  if (!items.length) return null;
  const municipio = await municipioElegido();
  const [cotizacion, filas] = await Promise.all([
    cotizar(items, usuario?.id ?? null, { municipio }),
    clientePublico().from("product_variants")
      .select("id, name, price_cents, product_id, products!inner(name, slug, product_images(variant_id, storage_path, sort_order))")
      .in("id", items.map((i) => i.id)),
  ]);
  if (filas.error) throw new Error("No se pudo leer el carrito", { cause: filas.error });
  const datos = new Map(filas.data.map((f) => [f.id, f]));
  const mayor = filas.data.length ? await datosMayorDe(new Map(filas.data.map((f) => [f.id, f.product_id]))) : null;
  const porProducto = new Map<string, number>();
  for (const i of items) {
    const p = datos.get(i.id)?.product_id;
    if (p) porProducto.set(p, (porProducto.get(p) ?? 0) + i.cantidad);
  }
  const lineas: LineaCarrito[] = [];
  const retirados: string[] = [];
  for (const i of items) {
    const d = datos.get(i.id);
    const l = cotizacion.lineas[i.id];
    if (!d || !l) {
      retirados.push(i.id);
      continue;
    }
    const fotos = d.products.product_images.toSorted((a, b) => a.sort_order - b.sort_order);
    const alMayor = l.regla === "escala" || l.regla === "especial";
    lineas.push({
      id: i.id, cantidad: i.cantidad, nombre: d.products.name, variante: d.name, slug: d.products.slug,
      imagen: (fotos.find((f) => f.variant_id === i.id) ?? fotos[0])?.storage_path ?? null,
      precio: l.precio, detalle: d.price_cents, total: l.total, regla: l.regla, maximo: cotizacion.faltantes[i.id] ?? null,
      // Si el pedido completo no llega al mínimo al por mayor, ese aviso va primero.
      ahorro: cotizacion.faltaMayor ? null : siguienteAhorro({
        detalle: d.price_cents, vigente: alMayor ? d.price_cents : l.precio, cantidad: i.cantidad,
        cantidadProducto: porProducto.get(d.product_id), mayor: mayor?.porVariante[i.id],
      }),
    });
  }
  lineas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.variante.localeCompare(b.variante, "es"));
  return {
    lineas, retirados, cotizacion, municipio,
    unidades: items.reduce((s, i) => s + i.cantidad, 0),
    listo: lineas.length > 0 && !retirados.length && !lineas.some((l) => l.maximo !== null),
  };
});
export type VistaCarrito = NonNullable<Awaited<ReturnType<typeof verCarrito>>>;
