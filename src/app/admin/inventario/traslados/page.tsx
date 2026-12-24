import type { Metadata } from "next";
import Link from "next/link";
import { Truck } from "lucide-react";
import { avanzarTraslado } from "@/acciones/panel/inventario";
import { Encabezado, Pildoras, Seccion } from "@/components/admin/campos";
import { ESTADO_TRASLADO } from "@/components/admin/estado";
import { FormAccion } from "@/components/admin/formulario";
import { NuevoTraslado } from "@/components/admin/nuevo-traslado";
import { EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { almacenes, leer, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Traslados" };
export const instant = false;

export default async function Traslados({ searchParams }: PageProps<"/admin/inventario/traslados">) {
  const u = await exigirRol("admin", "almacen");
  const ver = uno((await searchParams).ver) === "cerrados" ? "cerrados" : "", db = await clienteSesion();
  const [r, todos, yo] = await Promise.all([
    db.from("stock_transfers").select("id, status, created_at, received_at, from_warehouse_id, to_warehouse_id, orders(number), stock_transfer_items(quantity, product_variants(name, sku, products(name)))")
      .in("status", ver ? ["recibido", "cancelado"] : ["pendiente", "en_transito"]).order("created_at", { ascending: false }).limit(50),
    almacenes(), db.from("staff_members").select("warehouse_id").eq("user_id", u.id).maybeSingle(),
  ]);
  const filas = leer(r), nombre = (id: string) => todos.find((a) => a.id === id)?.name ?? "Almacén inactivo";
  const mueve = (id: string) => u.rol === "admin" || !yo.data?.warehouse_id || yo.data.warehouse_id === id;
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/inventario", texto: "Inventario" }} titulo="Traslados" />
      <Pildoras etiqueta="Ver" base="/admin/inventario/traslados" clave="ver" valor={ver} opciones={[["", "Abiertos"], ["cerrados", "Cerrados"]]} />
      {!filas.length && <EstadoVacio icono={Truck} titulo="No hay traslados aquí" />}
      <div className="grid gap-5 lg:grid-cols-2">
        {filas.map((t) => {
          const boton = (estado: string, texto: string, variante: "principal" | "borde", confirmar?: string) => <FormAccion accion={avanzarTraslado} boton={texto} variante={variante} confirmar={confirmar} ocultos={{ traslado: t.id, estado }} />;
          return (
            <Seccion key={t.id} titulo={`${nombre(t.from_warehouse_id)} a ${nombre(t.to_warehouse_id)}`}>
              <p className="flex flex-wrap items-center gap-2 text-[15px]"><Etiqueta tono={t.status === "recibido" ? "exito" : t.status === "cancelado" ? "neutro" : "amarillo"}>{ESTADO_TRASLADO[t.status]}</Etiqueta>{t.orders && <>Para el pedido <Link href={`/admin/pedidos/${t.orders.number}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{t.orders.number}</Link></>}</p>
              <ul className="space-y-1 text-[15px]">{t.stock_transfer_items.map((i) => <li key={i.product_variants?.sku}><strong>{i.quantity}</strong> × {i.product_variants?.products?.name}, {i.product_variants?.name} <span className="text-sm text-gris">({i.product_variants?.sku})</span></li>)}</ul>
              <p className="text-sm text-gris">Creado: {fechaHora(t.created_at)}{t.received_at && `, recibido: ${fechaHora(t.received_at)}`}</p>
              {!ver && (
                <div className="flex flex-wrap gap-2">
                  {t.status === "pendiente" && mueve(t.from_warehouse_id) && boton("en_transito", "Marcar enviado", "principal")}
                  {mueve(t.to_warehouse_id) && boton("recibido", `Recibido en ${nombre(t.to_warehouse_id)}`, t.status === "pendiente" ? "borde" : "principal", "¿Contaste y llegó todo?")}
                  {!t.orders && mueve(t.from_warehouse_id) && boton("cancelado", "Cancelar", "borde", "Las unidades vuelven a estar disponibles en el origen.")}
                </div>
              )}
            </Seccion>
          );
        })}
      </div>
      <Seccion titulo="Nuevo traslado"><NuevoTraslado almacenes={todos} origenes={todos.filter((a) => mueve(a.id)).map((a) => a.id)} /></Seccion>
    </div>
  );
}
