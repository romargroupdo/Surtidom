import type { Metadata } from "next";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { revisarDevolucion } from "@/acciones/panel/pedidos";
import { Encabezado, Pildoras, Seccion, Selector } from "@/components/admin/campos";
import { ESTADO_DEVOLUCION } from "@/components/admin/estado";
import { FormAccion } from "@/components/admin/formulario";
import { EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { almacenes, leer, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Devoluciones" };
export const instant = false;

export default async function Devoluciones({ searchParams }: PageProps<"/admin/devoluciones">) {
  const { rol } = await exigirRol("admin", "almacen");
  const ver = uno((await searchParams).ver) === "cerradas" ? "cerradas" : "";
  const [r, bodegas] = await Promise.all([
    (await clienteSesion()).from("returns").select("id, quantity, reason, status, created_at, orders(number, warehouse_id), order_items(product_name, variant_name, sku)")
      .in("status", ver ? ["apta", "no_apta", "rechazada"] : ["solicitada", "recibida"]).order("created_at", { ascending: false }).limit(100),
    almacenes(),
  ]);
  const filas = leer(r);
  return (
    <div className="space-y-6">
      <Encabezado titulo="Devoluciones" />
      <Pildoras etiqueta="Ver" base="/admin/devoluciones" clave="ver" valor={ver} opciones={[["", "Por revisar"], ["cerradas", "Revisadas"]]} />
      {!filas.length && <EstadoVacio icono={Undo2} titulo="No hay devoluciones aquí">Se registran desde el detalle de un pedido entregado.</EstadoVacio>}
      <div className="grid gap-5 lg:grid-cols-2">
        {filas.map((d) => {
          const boton = (estado: string, texto: string, variante: "principal" | "borde", confirmar?: string) => <FormAccion key={estado} accion={revisarDevolucion} boton={texto} variante={variante} confirmar={confirmar} ocultos={{ devolucion: d.id, estado }} />;
          return (
            <Seccion key={d.id} titulo={`${d.quantity} × ${d.order_items?.product_name}`}>
              <p className="flex flex-wrap items-center gap-2 text-[15px]"><Etiqueta tono={d.status === "apta" ? "exito" : "neutro"}>{ESTADO_DEVOLUCION[d.status]}</Etiqueta>{d.order_items?.variant_name}, {d.order_items?.sku}</p>
              <p className="text-[15px]">Motivo: {d.reason}</p>
              <p className="text-sm text-gris"><Link href={`/admin/pedidos/${d.orders?.number}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{d.orders?.number}</Link>, {fechaHora(d.created_at)}</p>
              {d.status === "solicitada" && <div className="flex flex-wrap gap-2">{boton("recibida", "Ya llegó", "principal")}{boton("rechazada", "Rechazar", "borde", "¿Rechazar esta devolución?")}</div>}
              {d.status === "recibida" && (rol === "admin" ? (
                <div className="space-y-4">
                  <FormAccion accion={revisarDevolucion} boton="Está bueno: volver a existencia" ocultos={{ devolucion: d.id, estado: "apta" }}>
                    <Selector name="almacen" etiqueta="Entra al almacén" defaultValue={d.orders?.warehouse_id}>{bodegas.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Selector>
                  </FormAccion>
                  {boton("no_apta", "No está apto para vender", "borde", "No volverá a existencia.")}
                </div>
              ) : <p className="text-[15px] text-gris">El administrador decide si vuelve a existencia.</p>)}
            </Seccion>
          );
        })}
      </div>
    </div>
  );
}
