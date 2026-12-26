import "server-only";
import { notFound } from "next/navigation";
import { leer, nombres } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { enlaceTemporal } from "@/lib/archivos";
import { envioJuyendoDe } from "@/lib/juyendo";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

/** Pedido completo para el equipo. Costos y ganancia solo se consultan si es administrador (RLS lo repite). */
export async function pedidoPanel(numero: string) {
  const u = await exigirRol("admin", "almacen");
  const db = await clienteSesion();
  const { data: o, error } = await db.from("orders")
    .select(`*, municipalities(name), provinces(name), warehouses(name), shipping_zones(name), businesses(id, name, tax_id),
      order_items(id, product_name, variant_name, sku, quantity, unit_price_cents, line_total_cents, price_rule),
      order_status_history(id, to_status, note, created_at, changed_by),
      shipments(id, carrier_name, tracking_number, tracking_url, received_by, proof_path, failure_reason),
      returns(id, order_item_id, quantity, reason, status)`)
    .eq("number", numero).maybeSingle();
  if (error) throw new Error("No se pudo leer el pedido", { cause: error });
  if (!o) notFound();
  const admin = u.rol === "admin";
  const secreto = clienteSecreto();
  const envio = o.shipments;
  const [pago, avisos, traslado, personas, foto, dinero, perfil, juyendo] = await Promise.all([
    // El encargado necesita saber cuánto cobrar; no ve comprobantes ni quién aprobó.
    secreto.from("payments").select("id, method_code, status, amount_cents").eq("order_id", o.id).order("created_at", { ascending: false }).limit(1).single(),
    secreto.from("notifications").select("template, created_at").eq("order_id", o.id).order("created_at"),
    db.from("stock_transfers").select("id, status, from:warehouses!stock_transfers_from_warehouse_id_fkey(name), to:warehouses!stock_transfers_to_warehouse_id_fkey(name)").eq("order_id", o.id),
    nombres([o.courier_id, ...o.order_status_history.map((h) => h.changed_by)]),
    enlaceTemporal("entregas", envio?.proof_path),
    admin ? costosDe(db, o.order_items.map((i) => i.id), envio?.id) : null,
    admin ? bloqueado(o.user_id, o.contact_phone) : null,
    envioJuyendoDe(o.id),
  ]);
  const comision = admin && pago.data ? leerUno(await db.from("payment_fees").select("fee_cents").eq("payment_id", pago.data.id).maybeSingle())?.fee_cents ?? null : null;
  return {
    ...o, admin, envio, juyendo, pago: leer(pago), avisos: leer(avisos), traslados: leer(traslado), personas, foto, alRecibirBloqueado: perfil,
    order_status_history: o.order_status_history.toSorted((a, b) => a.id - b.id),
    cuentas: dinero && { ...dinero, comision, ganancia: o.total_cents - o.itbis_cents - dinero.costo - dinero.envio - (comision ?? 0) },
    porCobrar: pago.data?.method_code === "contra_entrega" && pago.data.status === "pendiente" ? o.total_cents : 0,
  };
}
function leerUno<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error("No se pudo leer el pedido", { cause: error });
  return data;
}
async function costosDe(db: Awaited<ReturnType<typeof clienteSesion>>, items: string[], envioId?: string) {
  const [c, e, i] = await Promise.all([
    db.from("order_item_costs").select("order_item_id, unit_cost_cents").in("order_item_id", items),
    envioId ? db.from("shipment_costs").select("cost_cents").eq("shipment_id", envioId).maybeSingle() : null,
    db.from("order_items").select("id, quantity").in("id", items),
  ]);
  const costos = new Map(leer(c).map((x) => [x.order_item_id, x.unit_cost_cents]));
  return { costo: leer(i).reduce((s, x) => s + (costos.get(x.id) ?? 0) * x.quantity, 0), sinCosto: items.length - costos.size, envio: e?.data?.cost_cents ?? 0, envioAnotado: e?.data != null };
}
async function bloqueado(usuario: string | null, telefono: string) {
  const db = clienteSecreto();
  if (usuario) return leer(await db.from("profiles").select("cod_blocked").eq("id", usuario).single()).cod_blocked;
  const r = await db.from("orders").select("id, shipments!inner(id)").is("user_id", null).eq("contact_phone", telefono).eq("shipments.customer_rejected", true).limit(1);
  return leer(r).length > 0;
}
export type PedidoPanel = Awaited<ReturnType<typeof pedidoPanel>>;
