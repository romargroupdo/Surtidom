import "server-only";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

const CAMPOS = "id, number, status, updated_at, contact_name, contact_phone, street, house_number, sector, reference, latitude, longitude, total_cents, municipalities(name), order_items(id, product_name, variant_name, quantity), shipments(received_by, failure_reason)" as const;

/** Entregas de quien consulta: abiertas y las que cerró hoy (hora de Santo Domingo). */
export async function misEntregas() {
  const u = await exigirRol("repartidor", "admin");
  const db = await clienteSesion();
  const hoy = new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
  const base = () => db.from("orders").select(CAMPOS).eq("courier_id", u.id);
  const [abiertas, hechas, enAlmacen] = await Promise.all([
    base().in("status", ["despachado", "en_camino", "intento_fallido"]).order("created_at"),
    base().eq("status", "entregado").gte("updated_at", `${hoy}T00:00:00-04:00`).order("updated_at", { ascending: false }),
    db.from("orders").select("*", { count: "exact", head: true }).eq("courier_id", u.id).in("status", ["recibido", "confirmado", "preparando"]),
  ]);
  const lista = leer(abiertas), cobros = await porCobrar(lista.map((o) => o.id));
  return { abiertas: lista.map((o) => ({ ...o, cobrar: cobros.get(o.id) ?? 0 })), hechas: leer(hechas), enAlmacen: enAlmacen.count ?? 0 };
}
export async function miEntrega(numero: string) {
  const u = await exigirRol("repartidor", "admin");
  const o = (await (await clienteSesion()).from("orders").select(CAMPOS).eq("number", numero).eq("courier_id", u.id).in("status", ["despachado", "en_camino", "intento_fallido", "entregado"]).maybeSingle()).data;
  return o && { ...o, cobrar: (await porCobrar([o.id])).get(o.id) ?? 0 };
}
/** El repartidor no lee los pagos; solo recibe cuánto cobrar de sus pedidos, ya comprobados arriba. */
async function porCobrar(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  return new Map(leer(await clienteSecreto().from("payments").select("order_id, amount_cents").in("order_id", ids).eq("method_code", "contra_entrega").eq("status", "pendiente")).map((p) => [p.order_id, p.amount_cents]));
}
