"use server";

import { z } from "zod";
import { bloqueado, ipCliente, permitir } from "@/lib/limite";
import { clienteSecreto } from "@/lib/supabase/server";
import type { Enums } from "@/lib/supabase/types";

export type Rastreo = {
  id: string; numero: string; min: number | null; max: number | null; metodo: Enums<"shipping_method">;
  guia: { empresa: string | null; numero: string | null; enlace: string | null }; historial: { estado: Enums<"order_status">; fecha: string }[];
};
export type RespuestaRastreo = { pedido?: Rastreo; mensaje?: string };
const NO = "No encontramos un pedido con esos datos. Revisa el número y los 4 dígitos.";
const DEMASIADOS = "Demasiados intentos. Prueba más tarde o escríbenos por WhatsApp.";

/** Público: solo estados, fechas y guía. Nunca nombre, teléfono, dirección, notas, artículos ni montos. */
export async function rastrear(entrada: unknown): Promise<RespuestaRastreo> {
  const r = z.object({ numero: z.string().trim().toUpperCase().transform((v) => (/^\d+$/.test(v) ? `SD-${v}` : v)).pipe(z.string().regex(/^SD-\d{1,12}$/)), digitos: z.string().trim().regex(/^\d{4}$/) }).safeParse(entrada);
  if (!r.success) return { mensaje: "Escribe el número de pedido, como SD-1024, y los últimos 4 dígitos de tu teléfono." };
  const { numero, digitos } = r.data;
  // Solo los fallos cuentan contra el pedido: 10 al día hacen inútil adivinar los 4 dígitos.
  if (!(await permitir("rastreo_ip", await ipCliente())) || (await bloqueado("rastreo_fallo", numero))) return { mensaje: DEMASIADOS };
  const { data: o, error } = await clienteSecreto().from("orders")
    .select("id, number, contact_phone, shipping_method, eta_min_days, eta_max_days, shipments(carrier_name, tracking_number, tracking_url), order_status_history(id, to_status, created_at)").eq("number", numero).maybeSingle();
  if (error) return { mensaje: "Algo falló de nuestro lado. Prueba otra vez." };
  if (!o || o.contact_phone.slice(-4) !== digitos) {
    await permitir("rastreo_fallo", numero);
    return { mensaje: NO };
  }
  return { pedido: {
    id: o.id, numero: o.number, min: o.eta_min_days, max: o.eta_max_days, metodo: o.shipping_method,
    guia: { empresa: o.shipments?.carrier_name ?? null, numero: o.shipments?.tracking_number ?? null, enlace: o.shipments?.tracking_url ?? null },
    historial: o.order_status_history.toSorted((a, b) => a.id - b.id).map((h) => ({ estado: h.to_status, fecha: h.created_at })),
  } };
}
