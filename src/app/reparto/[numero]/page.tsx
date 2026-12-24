import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { noEntregado, salirAEntregar } from "@/acciones/reparto";
import { Entrada, Seccion, Selector } from "@/components/admin/campos";
import { Entregar } from "@/components/admin/entregar";
import { EstadoPedido } from "@/components/admin/estado";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso } from "@/components/ui/basicos";
import { enlaceWhatsapp, mensajeAviso } from "@/lib/avisos";
import { dinero, telefono } from "@/lib/formato";
import { enlaceMapa } from "@/lib/mapa";
import { miEntrega } from "@/lib/reparto";

export const metadata: Metadata = { title: "Entrega" };
export const instant = false;
const accion = "flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-suave text-sm font-semibold hover:bg-borde";

export default async function Entrega({ params }: PageProps<"/reparto/[numero]">) {
  const o = (await miEntrega((await params).numero)) ?? notFound();
  const aviso = { numero: o.number, nombre: o.contact_name, telefono: o.contact_phone, total: dinero(o.total_cents) };
  const lista = o.status === "entregado";
  return (
    <div className="space-y-6">
      <div>
        <Link href="/reparto" className="inline-flex min-h-11 items-center text-[15px] text-gris underline underline-offset-4">Mis entregas</Link>
        <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold tracking-tight">{o.number} <EstadoPedido estado={o.status} /></h1>
      </div>
      {lista ? (
        <><Aviso tipo="exito">Entregado. Recibió {o.shipments?.received_by}.</Aviso>
          <a href={enlaceWhatsapp(o.contact_phone, mensajeAviso("entrega", aviso))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-campo px-6 font-semibold hover:bg-suave"><MessageCircle aria-hidden className="size-5" /> Avisar entrega</a></>
      ) : (
        <>
          <div className="rounded-tarjeta bg-tinta p-5 text-white">
            <p>{o.cobrar ? "Cobrar al entregar" : "No cobres nada"}</p><p className="font-titulo text-3xl font-bold text-amarillo">{o.cobrar ? dinero(o.cobrar) : "Ya está pagado"}</p>
          </div>
          <Seccion titulo={o.contact_name}>
            <div className="leading-7"><p>{o.street} {o.house_number}, {o.sector}, {o.municipalities?.name}</p><p>Referencia: <strong>{o.reference}</strong></p><p className="text-gris">{telefono(o.contact_phone)}</p></div>
            <div className="grid grid-cols-3 gap-2">
              <a href={`tel:+1${o.contact_phone}`} className={accion}><Phone aria-hidden className="size-5" /> Llamar</a>
              <a href={enlaceWhatsapp(o.contact_phone, mensajeAviso("despacho", aviso))} target="_blank" rel="noopener noreferrer" className={accion}><MessageCircle aria-hidden className="size-5" /> WhatsApp</a>
              <a href={enlaceMapa(o, o.municipalities?.name)} target="_blank" rel="noopener noreferrer" className={accion}><MapPin aria-hidden className="size-5" /> Maps</a>
            </div>
          </Seccion>
          {o.status === "en_camino" ? (
            <>
              <Seccion titulo="Entregar"><Entregar pedido={o.id} cobrar={o.cobrar ? dinero(o.cobrar) : null} /></Seccion>
              <details className="rounded-tarjeta border border-borde px-5"><summary className="flex min-h-14 cursor-pointer items-center font-semibold">No se pudo entregar</summary>
                <FormAccion className="pb-5" accion={noEntregado} boton="Registrar intento fallido" variante="negro" ocultos={{ pedido: o.id }} ancho>
                  <Selector name="motivo" etiqueta="Motivo" defaultValue=""><option value="">Elige el motivo</option>{["No había nadie", "No contestó el teléfono", "Dirección incorrecta", "Pidió otra fecha", "No tenía el dinero", "No quiso recibirlo"].map((m) => <option key={m}>{m}</option>)}</Selector>
                  <Entrada name="detalle" etiqueta="Detalle (opcional)" maxLength={200} ayuda="El cliente lo verá en su pedido." />
                </FormAccion></details>
            </>
          ) : (
            <Seccion titulo={o.status === "intento_fallido" ? "Intentar otra vez" : "Salir a entregar"}>
              {o.status === "intento_fallido" && <Aviso tipo="error">Último intento: {o.shipments?.failure_reason}</Aviso>}
              <FormAccion key={o.status} accion={salirAEntregar} boton="Voy en camino" ocultos={{ pedido: o.id }} ancho />
            </Seccion>
          )}
          <Seccion titulo="Lleva"><ul className="space-y-2 text-[15px]">{o.order_items.map((i) => <li key={i.id}><strong>{i.quantity}</strong> × {i.product_name}{i.variant_name !== "Única" && `, ${i.variant_name}`}</li>)}</ul></Seccion>
        </>
      )}
    </div>
  );
}
