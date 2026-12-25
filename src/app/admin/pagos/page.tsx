import type { Metadata } from "next";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { revisarPago } from "@/acciones/panel/pedidos";
import { Encabezado, Seccion } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { FormAccion } from "@/components/admin/formulario";
import { BotonEnlace, EstadoVacio } from "@/components/ui/basicos";
import { MOTIVOS_COMPROBANTE } from "@/lib/opciones";
import { leer } from "@/lib/admin";
import { enlaceTemporal } from "@/lib/archivos";
import { exigirRol } from "@/lib/auth";
import { dinero, fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pagos por revisar" };
export const instant = false;

export default async function Pagos() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("payments")
    .select("id, amount_cents, orders!inner(number, status, contact_name, created_at), payment_proofs(storage_path, status, created_at)")
    .eq("status", "en_revision").eq("orders.status", "pago_pendiente").order("updated_at").limit(50));
  const pagos = await Promise.all(filas.map(async (p) => {
    const ultimo = p.payment_proofs.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return { ...p, ultimo, enlace: await enlaceTemporal("comprobantes", ultimo?.storage_path) };
  }));
  return (
    <div className="space-y-6">
      <Encabezado titulo="Pagos por revisar" />
      {!pagos.length && <EstadoVacio icono={ReceiptText} titulo="No hay comprobantes por revisar" accion={<BotonEnlace href="/admin/pedidos?estado=pago_pendiente" variante="borde">Ver pagos pendientes</BotonEnlace>} />}
      <div className="grid gap-5 lg:grid-cols-2">
        {pagos.map((p) => (
          <Seccion key={p.id} titulo={<Link href={`/admin/pedidos/${p.orders.number}`} className="underline underline-offset-4">{p.orders.number}</Link>}>
            <p className="text-[15px]">{p.orders.contact_name}</p>
            <p className="font-titulo text-3xl font-bold">{dinero(p.amount_cents)}</p>
            {p.ultimo && <p className="text-sm text-gris">Comprobante del {fechaHora(p.ultimo.created_at)}</p>}
            {p.enlace ? <a href={p.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-campo px-6 font-semibold hover:bg-suave">Abrir comprobante</a> : <p className="text-error">No se pudo abrir el archivo.</p>}
            <p className="text-sm text-gris">Comprueba en tu banco que el dinero llegó. Una foto no lo demuestra.</p>
            <FormAccion accion={revisarPago} boton="Aprobar pago" confirmar={`¿Ya viste los ${dinero(p.amount_cents)} en tu cuenta?`} ocultos={{ pago: p.id, decision: "aprobar" }} ancho />
            <details><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium text-error">Rechazar</summary>
              <FormAccion className="pt-3" accion={revisarPago} boton="Rechazar comprobante" variante="negro" ocultos={{ pago: p.id, decision: "rechazar" }}><EntradaLista opciones={MOTIVOS_COMPROBANTE} name="nota" etiqueta="Motivo" maxLength={300} ayuda="El cliente lo verá y podrá subir otro." /></FormAccion>
            </details>
          </Seccion>
        ))}
      </div>
    </div>
  );
}
