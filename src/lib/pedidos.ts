import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { usuarioActual } from "@/lib/auth";
import { env } from "@/lib/env";
import { clienteSecreto } from "@/lib/supabase/server";

/**
 * El invitado abre su pedido con un enlace secreto. Sale de la clave del pedido y un secreto del
 * servidor: si toca dos veces, ambos intentos reciben el mismo enlace. En la base solo queda su hash.
 */
export const claveInvitado = (clavePedido: string) =>
  createHmac("sha256", env().RATE_LIMIT_SALT).update(`enlace-pedido:${clavePedido}`).digest("base64url");
export const hashClave = (clave: string) => createHash("sha256").update(clave).digest("hex");

/** Devuelve el pedido solo a su dueño o a quien trae el enlace secreto. null para todos los demás. */
export const pedidoAutorizado = cache(async (numero: string, clave?: string) => {
  if (!/^SD-\d{1,12}$/.test(numero)) return null;
  const { data, error } = await clienteSecreto().from("orders").select("id, user_id, guest_token_hash, status").eq("number", numero).maybeSingle();
  if (error) throw new Error("No se pudo leer el pedido", { cause: error });
  if (!data) return null;
  if (data.user_id) {
    const usuario = await usuarioActual();
    return usuario?.id === data.user_id ? { id: data.id, estado: data.status, usuarioId: data.user_id } : null;
  }
  if (!clave || !data.guest_token_hash) return null;
  const [a, b] = [Buffer.from(hashClave(clave)), Buffer.from(data.guest_token_hash)];
  return a.length === b.length && timingSafeEqual(a, b) ? { id: data.id, estado: data.status, usuarioId: null } : null;
});

/** Columnas elegidas a mano: sin costos, almacén, repartidor ni datos internos. */
export async function detallePedido(id: string) {
  const db = clienteSecreto();
  const { data: o, error } = await db
    .from("orders")
    .select(`number, status, created_at, contact_name, contact_phone, sector, street, house_number, reference,
      municipalities(name), provinces(name), shipping_method, eta_min_days, eta_max_days,
      subtotal_cents, discount_cents, shipping_cents, itbis_cents, total_cents, payment_due_at,
      fiscal_requested, fiscal_tax_id, fiscal_name,
      order_items(id, product_name, variant_name, quantity, unit_price_cents, line_total_cents),
      order_status_history(id, to_status, note, created_at), shipments(carrier_name, tracking_number, tracking_url, received_by),
      payments(method_code, status, created_at, payment_proofs(storage_path, status, rejection_reason, created_at))`)
    .eq("id", id)
    .single();
  if (error) throw new Error("No se pudo leer el pedido", { cause: error });
  const pago = o.payments.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const comprobante = pago?.payment_proofs.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const recibe = pago?.method_code === "transferencia" && o.status === "pago_pendiente";
  return {
    ...o,
    order_status_history: o.order_status_history.toSorted((a, b) => a.id - b.id),
    pago,
    comprobante: comprobante && { estado: comprobante.status, motivo: comprobante.rejection_reason, ruta: comprobante.storage_path },
    recibeComprobante: recibe,
    sePuedeCancelar: (o.status === "pago_pendiente" || o.status === "recibido") && pago?.status !== "en_revision" && pago?.status !== "aprobado",
    cuentas: recibe ? await cuentasBancarias() : null,
  };
}
export type DetallePedido = Awaited<ReturnType<typeof detallePedido>>;

/** Solo se muestran a quien ya hizo un pedido por transferencia. */
async function cuentasBancarias() {
  const { data, error } = await clienteSecreto().from("store_settings").select("value, is_example").eq("key", "cuentas_bancarias").single();
  if (error) throw new Error("No se pudieron leer las cuentas", { cause: error });
  return { ejemplo: data.is_example, lista: data.value as { banco: string; tipo: string; numero: string; titular: string }[] };
}
