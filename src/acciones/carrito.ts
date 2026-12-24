"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { agregarAlCarrito, cambiarCantidad, guardarMunicipio } from "@/lib/carrito";
import { MAX_CANTIDAD } from "@/lib/carrito-cookie";
import { clientePublico } from "@/lib/supabase/server";

export type Resultado = "ok" | "lleno" | "no_disponible" | "elegir" | "error";
const cantidadValida = z.number().int().min(1).max(MAX_CANTIDAD);

export async function agregar(varianteId: string, cantidad: number): Promise<Resultado> {
  const r = z.object({ id: z.uuid(), cantidad: cantidadValida }).safeParse({ id: varianteId, cantidad });
  if (!r.success) return "error";
  const { data, error } = await clientePublico().from("product_variants").select("id").eq("id", r.data.id).maybeSingle();
  if (error) return "error";
  if (!data) return "no_disponible";
  const hecho = await agregarAlCarrito(data.id, r.data.cantidad);
  refresh();
  return hecho;
}

/** Botón "+" de las tarjetas: agrega directo si no hay nada que elegir. */
export async function agregarProducto(productoId: string): Promise<Resultado> {
  if (!z.uuid().safeParse(productoId).success) return "error";
  const { data, error } = await clientePublico().rpc("variantes_publicas", { p_product: productoId });
  if (error) return "error";
  if (data.length > 1) return "elegir";
  if (!data[0]?.id || data[0].stock === "agotado") return "no_disponible";
  const hecho = await agregarAlCarrito(data[0].id, 1);
  refresh();
  return hecho;
}

export async function cambiar(varianteId: string, cantidad: number): Promise<void> {
  const r = z.object({ id: z.uuid(), cantidad: z.number().int().min(0).max(MAX_CANTIDAD) }).safeParse({ id: varianteId, cantidad });
  if (!r.success) return;
  await cambiarCantidad(r.data.id, r.data.cantidad);
  refresh();
}

export async function elegirMunicipio(codigo: string): Promise<void> {
  if (codigo !== "" && !/^DO\d{6}$/.test(codigo)) return;
  await guardarMunicipio(codigo);
  refresh();
}
