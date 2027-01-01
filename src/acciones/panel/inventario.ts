"use server";

import { z } from "zod";
import { mensajeDe, operar, type Resultado } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { entero, esquemaId } from "@/lib/validacion-panel";

const ROLES = ["admin", "almacen"] as const;
const lugar = { almacen: esquemaId, variante: esquemaId };

/** Guarda de una vez lo contado o lo que llegó. Cada artículo va por separado: si uno falla, los demás quedan guardados. */
export async function guardarInventario(entrada: unknown): Promise<Resultado & { fallos?: Record<string, string> }> {
  const fallos: Record<string, string> = {};
  let total = 0;
  const cantidad = entero(0, 1_000_000, "Revisa las cantidades");
  const r = await operar([...ROLES], z.object({
    almacen: esquemaId, modo: z.enum(["conteo", "entrada"]), motivo: z.string().trim().min(3, "Elige el motivo").max(200),
    articulos: z.array(z.object({ id: esquemaId, visto: cantidad, cantidad })).min(1, "No hay cambios que guardar").max(200, "Guarda hasta 200 artículos a la vez")
      .refine((a) => new Set(a.map((x) => x.id)).size === a.length, "Hay un artículo repetido"),
  }), entrada, async (d, db) => {
    total = d.articulos.length;
    const actual = new Map<string, number>();
    if (d.modo === "conteo") {
      const niveles = await db.from("inventory_levels").select("variant_id, on_hand").eq("warehouse_id", d.almacen).in("variant_id", d.articulos.map((a) => a.id));
      if (niveles.error) return niveles;
      niveles.data.forEach((x) => actual.set(x.variant_id, x.on_hand));
    }
    for (const a of d.articulos) {
      const hay = actual.get(a.id) ?? 0;
      // Si salió o entró algo desde que se abrió la pantalla, la diferencia ya no sería la correcta.
      if (d.modo === "conteo" && hay !== a.visto) { fallos[a.id] = `La existencia cambió a ${hay} mientras contabas. Cuéntalo otra vez.`; continue; }
      const cambio = d.modo === "conteo" ? a.cantidad - hay : a.cantidad;
      if (!cambio) continue;
      const { error } = await db.rpc("adjust_stock", { p_warehouse: d.almacen, p_variant: a.id, p_type: d.modo === "conteo" ? "ajuste" : "entrada", p_quantity: cambio, p_reason: d.modo === "conteo" ? d.motivo : undefined });
      if (error) fallos[a.id] = mensajeDe(error);
    }
  }, "Inventario guardado.", ["productos"]);
  const n = Object.keys(fallos).length;
  return r.ok && n ? { ok: false, mensaje: `Se guardaron ${total - n} de ${total}. Revisa los que faltan.`, fallos } : r;
}

export const fijarMinimo = async (f: FormData) =>
  operar([...ROLES], z.object({ ...lugar, minimo: entero(0, 1_000_000, "Escribe el mínimo con un número") }), f,
    (d, db) => db.rpc("set_min_stock", { p_warehouse: d.almacen, p_variant: d.variante, p_min: d.minimo }), "Mínimo guardado.");

export const crearTraslado = async (entrada: unknown) =>
  operar([...ROLES], z.object({ desde: esquemaId, hacia: esquemaId, articulos: z.array(z.object({ id: esquemaId, cantidad: entero(1, 1_000_000, "Revisa las cantidades del traslado") })).min(1, "Agrega al menos un artículo").max(100) }), entrada,
    (d, db) => db.rpc("create_transfer", { p_from: d.desde, p_to: d.hacia, p_items: d.articulos.map((a) => ({ variant_id: a.id, quantity: a.cantidad })) }), "Traslado creado. Las unidades quedaron apartadas.", ["productos"]);

export const avanzarTraslado = async (f: FormData) =>
  operar([...ROLES], z.object({ traslado: esquemaId, estado: z.enum(["en_transito", "recibido", "cancelado"]) }), f,
    (d, db) => db.rpc("advance_transfer", { p_transfer: d.traslado, p_status: d.estado }), "Traslado actualizado.", ["productos"]);

/** Para elegir artículos al armar un traslado. */
export async function buscarArticulos(q: string): Promise<{ id: string; nombre: string; sku: string; niveles: Record<string, number> }[]> {
  await exigirRol(...ROLES);
  const { data } = await (await clienteSesion()).rpc("inventory_search", { p_text: String(q).slice(0, 80), p_limit: 8 });
  return (data ?? []).map((x) => ({
    id: x.variant_id, nombre: x.variant === "Única" ? x.product : `${x.product}, ${x.variant}`, sku: x.sku,
    niveles: Object.fromEntries(Object.entries(x.levels as Record<string, { on_hand: number; reserved: number }>).map(([k, n]) => [k, n.on_hand - n.reserved])),
  }));
}
