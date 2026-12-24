import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { Encabezado, Lista, Paginas, Pildoras } from "@/components/admin/campos";
import { ESTADO_DEVOLUCION, ESTADO_PAGO, METODO_PAGO } from "@/components/admin/estado";
import { EstadoVacio } from "@/components/ui/basicos";
import { leer, nombres, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, ESTADO_PEDIDO, fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

export const metadata: Metadata = { title: "Registro de cambios" };
export const instant = false;
const GRUPOS: Record<string, [string, string[]]> = {
  precios: ["Precios", ["product_variants", "variant_costs", "wholesale_rules", "price_tiers", "business_prices", "coupons"]], inventario: ["Inventario", ["inventory_levels"]],
  pedidos: ["Pedidos", ["orders"]], pagos: ["Pagos", ["payments", "payment_proofs", "payment_methods", "payment_fees", "shipment_costs"]], negocios: ["Negocios", ["businesses"]], equipo: ["Equipo", ["staff_members"]], tienda: ["Zonas y ajustes", ["shipping_zones", "store_settings"]],
};
const TABLA: Record<string, string> = {
  product_variants: "Variante", variant_costs: "Costo", wholesale_rules: "Regla al por mayor", price_tiers: "Escala", business_prices: "Precio especial", coupons: "Cupón", inventory_levels: "Existencia", orders: "Pedido", payments: "Pago",
  payment_proofs: "Comprobante", payment_methods: "Método de pago", businesses: "Negocio", staff_members: "Equipo", shipping_zones: "Zona", store_settings: "Ajuste", payment_fees: "Comisión", shipment_costs: "Costo de envío",
};
const ACCION: Record<string, string> = { insert: "nuevo", update: "cambió", delete: "se borró" };
const CAMPO: Record<string, string> = {
  status: "Estado", price_cents: "Precio", offer_cents: "Oferta", offer_starts_at: "Oferta desde", offer_ends_at: "Oferta hasta", cost_cents: "Costo", on_hand: "En almacén", reserved: "Apartadas", min_stock: "Mínimo",
  courier_id: "Repartidor", warehouse_id: "Almacén", needs_transfer: "Falta traslado", is_active: "Activo", is_example: "EJEMPLO", name: "Nombre", sku: "SKU", barcode: "Código de barras", weight_grams: "Peso (g)", min_quantity: "Cantidad mínima",
  max_quantity: "Hasta", value: "Valor", role: "Rol", review_note: "Nota", reviewed_at: "Revisado", reviewed_by: "Revisó", rejection_reason: "Motivo", max_amount_cents: "Monto máximo", description: "Descripción", method_code: "Método", fee_cents: "Comisión", approved_at: "Aprobado", approved_by: "Aprobó", amount_cents: "Monto",
  min_days: "Días mínimos", max_days: "Días máximos", method: "Método", free_from_cents: "Gratis desde", allows_cod: "Pago al recibir", extra_kg_cents: "Kilo extra", included_weight_grams: "Peso incluido (g)", preferred_warehouse_id: "Almacén preferido",
  starts_at: "Desde", ends_at: "Hasta", code: "Código", type: "Tipo", min_subtotal_cents: "Compra mínima", max_uses: "Usos", max_uses_per_customer: "Usos por cliente", sale_unit: "Unidad de venta", units_per_box: "Unidades por caja", payment_due_at: "Vence",
};
const VALOR: Record<string, string> = { ...ESTADO_DEVOLUCION, ...ESTADO_PAGO, ...METODO_PAGO, ...ESTADO_PEDIDO, almacen: "Encargado de almacén", repartidor: "Repartidor", admin: "Administrador", suspendido: "Suspendido" };
const OMITIR = new Set(["id", "updated_at", "created_at", "seller_id", "guest_token_hash", "request_hash", "idempotency_key"]);
const objeto = (j: Json) => (j && typeof j === "object" && !Array.isArray(j) ? j : {}) as Record<string, Json>;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
const cadena = (v: Json | undefined) => (typeof v === "string" ? v : null);

export default async function Registro({ searchParams }: PageProps<"/admin/registro">) {
  await exigirRol("admin");
  const s = await searchParams, n = pagina(s.pagina), tema = uno(s.tema) in GRUPOS ? uno(s.tema) : "";
  const db = await clienteSesion();
  let c = db.from("audit_log").select("id, actor_id, action, table_name, row_id, before, after, created_at", { count: "estimated" });
  if (tema) c = c.in("table_name", GRUPOS[tema][1]);
  const r = await c.order("id", { ascending: false }).range((n - 1) * PAGINA, n * PAGINA - 1), filas = leer(r), datos = filas.map((f) => objeto(f.after ?? f.before));
  const ids = (k: string) => [...new Set(filas.flatMap((f) => [objeto(f.before)[k], objeto(f.after)[k]]).map(cadena).filter((x) => x !== null))];
  const [quien, almacenes, variantes, pedidos, pagos, envios] = await Promise.all([
    nombres([...filas.map((f) => f.actor_id), ...ids("courier_id"), ...ids("user_id"), ...ids("reviewed_by"), ...ids("approved_by")]), db.from("warehouses").select("id, name"),
    db.from("product_variants").select("id, name, products(name)").in("id", ids("variant_id")), db.from("orders").select("id, number").in("id", ids("order_id")),
    db.from("payments").select("id, orders(number)").in("id", ids("payment_id")), db.from("shipments").select("id, orders(number)").in("id", ids("shipment_id")),
  ]);
  // Nombres en lugar de identificadores.
  const alias = new Map([...quien, ...leer(almacenes).map((x) => [x.id, x.name] as const), ...leer(variantes).map((x) => [x.id, `${x.products?.name}${x.name === "Única" ? "" : `, ${x.name}`}`] as const), ...leer(pedidos).map((x) => [x.id, x.number] as const), ...[...leer(pagos), ...leer(envios)].map((x) => [x.id, x.orders.number] as const)]);
  const texto = (v: Json | undefined, k: string): string => {
    if (v == null || v === "") return "vacío";
    if (typeof v === "boolean") return v ? "Sí" : "No";
    if (k.endsWith("_cents") && typeof v === "number") return dinero(v);
    if (k.endsWith("_at") && typeof v === "string") return fechaHora(v);
    if (typeof v === "string") return (alias.get(v) ?? VALOR[v] ?? (UUID.test(v) ? "otro" : v)).slice(0, 120);
    return JSON.stringify(v).slice(0, 120);
  };
  const cual = (d: Record<string, Json>) => {
    const directo = [d.variant_id, d.order_id, d.payment_id, d.shipment_id].map(cadena).find((x) => x && alias.has(x));
    if (directo) return [alias.get(directo), alias.get(cadena(d.warehouse_id) ?? "")].filter(Boolean).join(", ");
    return texto(d.number ?? d.sku ?? d.name ?? d.code ?? d.key ?? d.user_id ?? "", "").replace(/^(vacío|otro)$/, "");
  };
  return (
    <div className="space-y-5">
      <Encabezado titulo="Registro de cambios" />
      <Pildoras etiqueta="Tema" base="/admin/registro" clave="tema" valor={tema} opciones={[["", "Todo"], ...Object.entries(GRUPOS).map(([k, [t]]): [string, string] => [k, t])]} />
      {!filas.length ? <EstadoVacio icono={ScrollText} titulo="No hay cambios registrados" /> : (
        <Lista>{filas.map((f, i) => {
          const a = objeto(f.before), d = objeto(f.after);
          const cambios = f.action === "update" ? Object.keys(d).filter((k) => !OMITIR.has(k) && JSON.stringify(a[k]) !== JSON.stringify(d[k])) : [];
          return (
            <li key={f.id} className="space-y-1 px-4 py-3 text-[15px]">
              <p><strong>{TABLA[f.table_name] ?? f.table_name} {ACCION[f.action]}</strong>{" "}<span className="break-words text-gris">{cual(datos[i])}</span></p>
              {f.action !== "update" && ["fee_cents", "cost_cents"].filter((k) => k in datos[i]).map((k) => <p key={k} className="text-sm">{CAMPO[k]}: <strong>{texto(datos[i][k], k)}</strong></p>)}
              {cambios.map((k) => <p key={k} className="break-words text-sm">{CAMPO[k] ?? k}: {texto(a[k], k)} → <strong>{texto(d[k], k)}</strong></p>)}
              <p className="text-sm text-gris">{fechaHora(f.created_at)}, {f.actor_id ? (quien.get(f.actor_id) ?? "cuenta eliminada") : "sistema o cliente"}</p>
            </li>
          );
        })}</Lista>
      )}
      <Paginas base="/admin/registro" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ tema }} />
    </div>
  );
}
