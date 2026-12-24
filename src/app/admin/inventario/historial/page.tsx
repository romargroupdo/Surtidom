import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { Encabezado, Lista, Paginas } from "@/components/admin/campos";
import { cx, EstadoVacio } from "@/components/ui/basicos";
import { leer, nombres, PAGINA, pagina } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Historial de inventario" };
export const instant = false;
const TIPO = { entrada: "Entrada", ajuste: "Ajuste", traslado: "Traslado", despacho: "Despacho", devolucion: "Devolución" } as const;

export default async function Historial({ searchParams }: PageProps<"/admin/inventario/historial">) {
  await exigirRol("admin", "almacen");
  const s = await searchParams, n = pagina(s.pagina), articulo = esquemaId.safeParse(s.articulo).data;
  let c = (await clienteSesion()).from("inventory_movements").select("id, type, quantity, reason, created_at, created_by, warehouses(name), orders(number), product_variants(name, sku, products(name))", { count: "exact" });
  if (articulo) c = c.eq("variant_id", articulo);
  const r = await c.order("id", { ascending: false }).range((n - 1) * PAGINA, n * PAGINA - 1), filas = leer(r), quien = await nombres(filas.map((m) => m.created_by));
  return (
    <div className="space-y-5">
      <Encabezado volver={{ href: "/admin/inventario", texto: "Inventario" }} titulo="Historial de inventario" />
      {articulo && <Link href="/admin/inventario/historial" className="inline-flex min-h-11 items-center underline underline-offset-4">Ver todos los artículos</Link>}
      {!filas.length ? <EstadoVacio icono={History} titulo="Todavía no hay movimientos" /> : (
        <Lista>
          {filas.map((m) => (
            <li key={m.id} className="flex justify-between gap-4 px-4 py-3 text-[15px]">
              <div className="min-w-0"><p className="font-medium">{m.product_variants?.products?.name}, {m.product_variants?.name}</p>
                <p className="text-sm text-gris">{TIPO[m.type]} en {m.warehouses?.name}{m.orders && `, pedido ${m.orders.number}`}{m.reason && `. ${m.reason}`}</p>
                <p className="text-sm text-gris">{fechaHora(m.created_at)}{m.created_by && `, ${quien.get(m.created_by) ?? "Cuenta eliminada"}`}</p></div>
              <strong className={cx("shrink-0 text-lg", m.quantity > 0 ? "text-exito" : "text-error")}>{m.quantity > 0 && "+"}{m.quantity}</strong>
            </li>
          ))}
        </Lista>
      )}
      <Paginas base="/admin/inventario/historial" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ articulo: articulo ?? "" }} />
    </div>
  );
}
