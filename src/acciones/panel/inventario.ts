"use server";

import { z } from "zod";
import { operar } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { entero, esquemaId } from "@/lib/validacion-panel";

const ROLES = ["admin", "almacen"] as const;
const lugar = { almacen: esquemaId, variante: esquemaId };

export const moverExistencia = async (f: FormData) =>
  operar([...ROLES], z.object({ ...lugar, tipo: z.enum(["entrada", "sumar", "restar"]), cantidad: entero(1, 1_000_000, "Escribe la cantidad con un número mayor que cero"), motivo: z.string().trim().max(200) }), f,
    (d, db) => db.rpc("adjust_stock", { p_warehouse: d.almacen, p_variant: d.variante, p_type: d.tipo === "entrada" ? "entrada" : "ajuste", p_quantity: d.tipo === "restar" ? -d.cantidad : d.cantidad, p_reason: d.motivo || undefined }),
    "Existencia actualizada.", ["productos"]);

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
