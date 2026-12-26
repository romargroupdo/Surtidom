import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { leerUbicacion } from "@/lib/ubicacion";
import { documento, telefonoRD } from "@/lib/validacion";
import { casilla, entero, pesos, texto, vacio } from "@/lib/validacion-panel";

export { documento };
/** Envío como lo devuelve Juyendo. Solo los campos que usamos; lo demás se ignora. */
export const esquemaEnvio = z.looseObject({
  id: z.string().min(1).max(100),
  codigo_orden: z.string().regex(/^EN\d{9}[A-Z]$/).nullish(),
  modo: z.string().nullish(),
  referencia_externa: z.string().nullish(),
  confirmacion: z.enum(["confirmado", "pendiente", "rechazado"]),
  estado: z.looseObject({ codigo: z.string(), nombre: z.string().nullish(), actualizado_en: z.iso.datetime({ offset: true }).nullish() }).nullish(),
  cobro: z.looseObject({ total: z.number().nullish(), ajuste_por_medidas: z.number().nullish() }).nullish(),
  creado_en: z.string().nullish(),
  cancelacion: z.looseObject({ cargo: z.number().nullish() }).nullish(),
  historial: z.array(z.looseObject({ estado: z.string(), motivo: z.string().nullish() })).nullish(),
});
export type EnvioJuyendo = z.infer<typeof esquemaEnvio>;
/** Lo que se guarda: sin nombre, cédula, dirección ni etiqueta. */
export const soloNecesario = (e: EnvioJuyendo) => ({
  id: e.id, codigo_orden: e.codigo_orden ?? null, modo: e.modo ?? null, referencia_externa: e.referencia_externa ?? null, confirmacion: e.confirmacion, creado_en: e.creado_en ?? null,
  estado: e.estado ? { codigo: e.estado.codigo, nombre: e.estado.nombre ?? null, actualizado_en: e.estado.actualizado_en ?? null } : null,
  cobro: e.cobro ? { total: e.cobro.total ?? null, ajuste_por_medidas: e.cobro.ajuste_por_medidas ?? null } : null,
  cancelacion: e.cancelacion ? { cargo: e.cancelacion.cargo ?? null } : null,
});
/** Motivo del estado actual, si el historial lo trae. */
export const motivoDe = (e: EnvioJuyendo) => e.historial?.findLast((h) => h.estado === e.estado?.codigo)?.motivo ?? undefined;

export const ubicacion = z.string("Escribe la ubicación").transform((v, c) => {
  const u = leerUbicacion(v);
  if (u) return u;
  c.addIssue({ code: "custom", message: /goo\.gl/.test(v) ? "Ese enlace es corto. Ábrelo, copia los dos números de la ubicación y pégalos aquí" : "Pega la ubicación como 19.2221, -70.5296, dentro del país" });
  return z.NEVER;
});
export const camposDocumento = (v: string) => (/^\d{11}$/.test(v) ? { cedula: v } : { pasaporte: v });

const numero = (max: number, mensaje: string) => z.preprocess((v) => (typeof v === "string" && /^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN), z.number(mensaje).gt(0, mensaje).max(max, `Máximo ${max}`));
export const esquemaPaquete = z.object({
  pedido: z.uuid("Vuelve a cargar la página"), documento, ubicacion,
  peso: numero(500, "Escribe el peso en kilos, como 1.5"), largo: numero(300, "Escribe el largo en centímetros"), ancho: numero(300, "Escribe el ancho en centímetros"), alto: numero(300, "Escribe el alto en centímetros"),
});
export type Paquete = z.infer<typeof esquemaPaquete>;
export type Bulto = Pick<Paquete, "peso" | "largo" | "ancho" | "alto">;

/** Configuración › Juyendo: cómo cobra la tienda el envío. */
export const esquemaTiendaJuyendo = z.object({
  activo: casilla, min: entero(0, 60, "Escribe los días mínimos"), max: entero(0, 60, "Escribe los días máximos"), gratisDesde: vacio(pesos()),
  peso: numero(500, "Escribe el peso en kilos, como 0.5"), largo: numero(300, "Escribe el largo en centímetros"), ancho: numero(300, "Escribe el ancho en centímetros"), alto: numero(300, "Escribe el alto en centímetros"),
}).refine((d) => d.max >= d.min, { path: ["max"], message: "Los días máximos no pueden ser menos que los mínimos" });
export const ajustesGuardados = z.object({ activo: z.literal(true), min: z.number(), max: z.number(), gratisDesde: z.number().nullish(), peso: z.number(), largo: z.number(), ancho: z.number(), alto: z.number() });

export type Pieza = { cantidad: number; gramos: number; largo: number | null; ancho: number | null; alto: number | null };
const arriba = (n: number) => Math.ceil(Number((n * 10).toFixed(4))) / 10;
/** Caja estimada para todo el pedido: suma el peso y el volumen, y nunca es menor que la pieza más grande. null si Juyendo no lo admite. */
export function armarPaquete(piezas: Pieza[], base: Bulto): Bulto | null {
  let peso = 0, volumen = 0;
  const caja = [0, 0, 0];
  for (const p of piezas) {
    const lados = (p.largo && p.ancho && p.alto ? [p.largo, p.ancho, p.alto] : [base.largo, base.ancho, base.alto]).toSorted((a, b) => b - a);
    peso += p.cantidad * (p.gramos > 0 ? p.gramos / 1000 : base.peso);
    volumen += p.cantidad * lados[0] * lados[1] * lados[2];
    lados.forEach((l, i) => { caja[i] = Math.max(caja[i], l); });
  }
  const largo = Math.max(caja[0], Math.cbrt(volumen)), ancho = Math.max(caja[1], Math.sqrt(volumen / largo)), alto = Math.max(caja[2], volumen / (largo * ancho));
  const b = { peso: Math.ceil(Number((peso * 100).toFixed(4))) / 100, largo: arriba(largo), ancho: arriba(ancho), alto: arriba(alto) };
  return b.peso > 0 && b.peso <= 500 && b.largo <= 300 ? b : null;
}
/** Lo que se guardó con el pedido al comprar. */
export const esquemaCotizado = z.object({ paquete: z.object({ peso: z.number(), largo: z.number(), ancho: z.number(), alto: z.number() }), flete: z.number(), seguro: z.number(), itbis: z.number(), total: z.number() });
export const esquemaRecogida = z.object({
  almacen: z.uuid("Vuelve a cargar la página"), nombre: texto(2, 120, "Escribe quién entrega el paquete"), telefono: telefonoRD, documento,
  direccion: texto(5, 255, "Escribe la dirección del almacén"), indicaciones: z.string().trim().max(255).default(""), ubicacion,
});

type Articulo = { product_name: string; variant_name: string; quantity: number; line_total_cents: number };
/** Valor declarado: lo que pagó el cliente por los artículos, con el descuento repartido y sin perder centavos. */
export function articulosDe(items: Articulo[], descuento: number): { descripcion: string; valor: number }[] {
  const subtotal = items.reduce((s, i) => s + i.line_total_cents, 0), total = subtotal - descuento;
  let antes = 0, puesto = 0;
  const lista = items.map((i) => {
    antes += i.line_total_cents;
    const hasta = subtotal ? Math.round((total * antes) / subtotal) : 0, valor = hasta - puesto;
    puesto = hasta;
    return { descripcion: `${i.quantity} x ${i.product_name}${i.variant_name === "Única" ? "" : `, ${i.variant_name}`}`.slice(0, 200), valor: valor / 100 };
  }).filter((a) => a.valor > 0);
  return lista.length && lista.length <= 30 ? lista : [{ descripcion: "Artículos del pedido", valor: Math.max(total, 100) / 100 }];
}
export const cuerpoPaquete = (p: Bulto, articulos: ReturnType<typeof articulosDe>) =>
  ({ articulos, peso_kg: p.peso, dimensiones_cm: { largo: p.largo, ancho: p.ancho, alto: p.alto } });

/** Firma de los avisos: HMAC-SHA256 de "{t}.{cuerpo}" y no más de 5 minutos de diferencia. */
export function firmaValida(secreto: string, cabecera: string | null, cuerpo: string, ahora = Date.now()): boolean {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(cabecera?.replace(/\s/g, "") ?? "");
  if (!secreto || !m || Math.abs(ahora / 1000 - Number(m[1])) > 300) return false;
  return timingSafeEqual(createHmac("sha256", secreto).update(`${m[1]}.${cuerpo}`).digest(), Buffer.from(m[2], "hex"));
}
