import type { Metadata } from "next";
import { Encabezado } from "@/components/admin/campos";
import { METODO_PAGO } from "@/components/admin/estado";
import { BotonImprimir } from "@/components/admin/imprimir";
import { Logo } from "@/components/logo";
import { dinero, fechaHora, METODO_ENVIO, telefono } from "@/lib/formato";
import { pedidoPanel } from "@/lib/pedido-panel";

export const metadata: Metadata = { title: "Hoja de despacho" };
export const instant = false;

export default async function Hoja({ params }: PageProps<"/admin/pedidos/[numero]/hoja">) {
  const o = await pedidoPanel((await params).numero);
  const unidades = o.order_items.reduce((s, i) => s + i.quantity, 0);
  const destino = (
    <>
      <p className="text-xl font-bold">{o.contact_name}</p>
      <p className="text-lg">{telefono(o.contact_phone)}</p>
      <p>{o.street} {o.house_number}, {o.sector}</p>
      <p>{o.municipalities?.name}, {o.provinces?.name}</p>
      <p>Referencia: {o.reference}</p>
    </>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="print:hidden"><Encabezado volver={{ href: `/admin/pedidos/${o.number}`, texto: `Pedido ${o.number}` }} titulo="Hoja y etiqueta"><BotonImprimir /></Encabezado></div>

      <section aria-label="Hoja de despacho" className="space-y-5 rounded-tarjeta border border-borde p-6 print:break-after-page print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4"><Logo /><div className="text-right"><p className="font-titulo text-2xl font-bold">{o.number}</p><p className="text-sm">{fechaHora(o.created_at)}</p></div></div>
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div>{destino}</div>
          <div className="space-y-1">
            <p>Sale de: <strong>{o.warehouses?.name}</strong></p>
            <p>Envío: {METODO_ENVIO[o.shipping_method]}{o.envio?.carrier_name && o.shipping_method !== "juyendo" && `, ${o.envio.carrier_name}`}</p>
            {o.envio?.tracking_number && <p className="break-all">Guía: {o.envio.tracking_number}</p>}
            {o.courier_id && <p>Repartidor: {o.personas.get(o.courier_id)}</p>}
            <p>Pago: {METODO_PAGO[o.pago.method_code]}</p>
            {o.porCobrar > 0 && <p className="text-lg font-bold">Cobrar {dinero(o.porCobrar)}</p>}
          </div>
        </div>
        <table className="w-full text-left text-[15px]">
          <thead><tr className="border-b-2 border-tinta"><th className="py-2 pr-2">Listo</th><th className="py-2 pr-2">Artículo</th><th className="py-2 text-right">Cantidad</th></tr></thead>
          <tbody>
            {o.order_items.map((i) => (
              <tr key={i.id} className="break-inside-avoid border-b border-borde align-top">
                <td className="py-3 pr-2"><span aria-hidden className="block size-5 border-2 border-tinta" /></td>
                <td className="py-3 pr-2"><span className="block font-medium">{i.product_name}{i.variant_name !== "Única" && `, ${i.variant_name}`}</span><span className="break-all text-sm">{i.sku}</span></td>
                <td className="py-3 text-right text-lg font-bold">{i.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap justify-between gap-2"><p>{unidades} {unidades === 1 ? "unidad" : "unidades"}</p><p>Total: <strong>{dinero(o.total_cents)}</strong> (ITBIS incluido {dinero(o.itbis_cents)})</p></div>
        <p className="pt-8">Recibido por: ______________________________ Fecha: ______________</p>
        <p className="text-sm">Resumen de pedido, no es comprobante fiscal.</p>
      </section>

      <section aria-label="Etiqueta" className="mx-auto max-w-md space-y-4 rounded-tarjeta border-2 border-tinta p-6">
        <div className="flex items-center justify-between gap-4"><Logo /><p className="font-titulo text-2xl font-bold">{o.number}</p></div>
        <div className="leading-7">{destino}</div>
        {o.porCobrar > 0 && <p className="rounded-xl border-2 border-tinta p-3 text-center text-xl font-bold">Cobrar {dinero(o.porCobrar)}</p>}
      </section>
    </div>
  );
}
