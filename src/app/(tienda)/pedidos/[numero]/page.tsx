import { enlaceTemporal } from "@/lib/archivos";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { EnVivo } from "@/components/tienda/en-vivo";
import { Guia, LineaTiempo } from "@/components/tienda/linea-tiempo";
import { CancelarPedido, CopiarEnlace, SubirComprobante, VolverAPedir } from "@/components/tienda/pedido-cliente";
import { Totales } from "@/components/tienda/totales";
import { Aviso, EsqueletoPagina, Etiqueta, Tarjeta } from "@/components/ui/basicos";
import { whatsappTienda } from "@/lib/catalogo";
import { dineroCorto, ESTADO_PEDIDO, fechaHora, METODO_ENVIO, plazo, telefono } from "@/lib/formato";
import { detallePedido, pedidoAutorizado, type DetallePedido } from "@/lib/pedidos";
import { SITIO } from "@/lib/sitio";
import { TIPOS_FISCALES, type TipoFiscal } from "@/lib/validacion";

// La dirección lleva la clave del invitado: no se guarda en buscadores ni se manda a otros sitios.
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false }, referrer: "no-referrer" };

type Props = PageProps<"/pedidos/[numero]">;
export default function PaginaPedido(p: Props) {
  return <div className="mx-auto max-w-5xl"><Suspense fallback={<EsqueletoPagina />}><Contenido {...p} /></Suspense></div>;
}

async function Contenido({ params, searchParams }: Props) {
  const [{ numero }, s] = await Promise.all([params, searchParams]);
  const clave = typeof s.clave === "string" ? s.clave : undefined;
  const pedido = (await pedidoAutorizado(numero, clave)) ?? notFound();
  const [o, whatsapp] = await Promise.all([detallePedido(pedido.id), whatsappTienda()]);
  const cerrado = o.status === "cancelado" || o.status === "devuelto";
  const mensaje = `Hola, soy ${o.contact_name}. Hice el pedido ${o.number} por ${dineroCorto(o.total_cents)}.`;

  return (
    <div className="space-y-6">
      <EnVivo pedidoId={pedido.id} />
      {s.nuevo === "1" && !cerrado ? (
        <div className="flex flex-col items-center rounded-banner bg-amarillo px-6 py-8 text-center">
          <CheckCircle2 aria-hidden className="size-10" />
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Recibimos tu pedido</h1>
          <p className="mt-1 text-lg">Número <strong className="font-titulo" data-testid="numero">{o.number}</strong></p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Pedido {o.number}</h1>
          <Etiqueta tono={o.status === "entregado" ? "exito" : cerrado ? "error" : "amarillo"}>{ESTADO_PEDIDO[o.status]}</Etiqueta>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Pago o={o} clave={clave} />
          {!pedido.usuarioId && (
            <Seccion titulo="Guarda este enlace">
              <p className="text-[15px] text-gris">Compraste como invitado. Con este enlace vuelves a ver tu pedido; no lo compartas.</p>
              <CopiarEnlace enlace={`${SITIO}/pedidos/${o.number}?clave=${clave}`} />
            </Seccion>
          )}
          {whatsapp && (
            <a href={`https://wa.me/1${whatsapp}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-campo px-6 font-semibold hover:bg-suave">
              <MessageCircle aria-hidden className="size-5" /> Escribir por WhatsApp
            </a>
          )}
          <Seccion titulo="Entrega">
            <div className="text-[15px] leading-6">
              <p className="font-semibold">{METODO_ENVIO[o.shipping_method]}{o.eta_min_days !== null && o.eta_max_days !== null && `. ${plazo(o.eta_min_days, o.eta_max_days)}`}</p>
              <p>{o.contact_name}, {telefono(o.contact_phone)}</p>
              <p>{o.street} {o.house_number}, {o.sector}, {o.municipalities?.name}, {o.provinces?.name}</p>
              <p className="text-gris">{o.reference}</p>
            </div>
          </Seccion>
          <Seccion titulo="Seguimiento">
            <Guia empresa={o.shipments?.carrier_name ?? null} numero={o.shipments?.tracking_number ?? null} enlace={o.shipments?.tracking_url ?? null} />
            <LineaTiempo historial={o.order_status_history.map((h) => ({ estado: h.to_status, fecha: h.created_at, nota: h.note }))} />
            {o.shipments?.received_by && <p className="text-[15px]">Recibió: <strong>{o.shipments.received_by}</strong></p>}
          </Seccion>
          <VolverAPedir numero={o.number} clave={clave} />
          {o.sePuedeCancelar && <CancelarPedido numero={o.number} clave={clave} />}
        </div>
        <Seccion titulo="Resumen de pedido">
          <ul className="space-y-3 text-[15px]">
            {o.order_items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4">
                <span className="min-w-0"><span className="block font-medium">{i.product_name}</span><span className="text-sm text-gris">{i.variant_name !== "Única" && `${i.variant_name}. `}{i.quantity} × {dineroCorto(i.unit_price_cents)}</span></span>
                <span className="whitespace-nowrap font-semibold">{dineroCorto(i.line_total_cents)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-borde pt-4"><Totales q={{ subtotal: o.subtotal_cents, descuento: o.discount_cents, envio: o.shipping_cents, recargoPeso: 0, itbis: o.itbis_cents, total: o.total_cents }} /></div>
          {o.fiscal_requested && <p className="text-sm">Comprobante solicitado: {TIPOS_FISCALES[o.fiscal_requested as TipoFiscal]}, {o.fiscal_name}, {o.fiscal_tax_id}.</p>}
          <p className="text-sm text-gris">Resumen de pedido, no es comprobante fiscal.</p>
        </Seccion>
      </div>
    </div>
  );
}

const Seccion = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <Tarjeta className="space-y-4"><h2 className="text-lg font-bold">{titulo}</h2>{children}</Tarjeta>
);

function Pago({ o, clave }: { o: DetallePedido; clave?: string }) {
  if (o.status === "cancelado" && o.pago?.status !== "reembolsado") return <Aviso tipo="error">Este pedido fue cancelado. {o.order_status_history.at(-1)?.note}</Aviso>;
  if (o.pago?.status === "reembolsado") return <Aviso>Registramos la devolución de tu dinero.</Aviso>;
  if (o.status === "entregado" || o.status === "devuelto") return null;
  if (o.pago?.method_code === "contra_entrega") {
    return <Seccion titulo="Pago al recibir"><p className="text-[15px]">Ten listos <strong>{dineroCorto(o.total_cents)}</strong> al recibir. {o.status === "recibido" && " Te contactaremos para confirmar el pedido."}</p></Seccion>;
  }
  if (!o.recibeComprobante) return null;
  const c = o.comprobante;
  return (
    <Seccion titulo="Pago por transferencia">
      {c?.estado === "en_revision" ? (
        <Aviso tipo="exito">Recibimos tu comprobante y lo estamos revisando.</Aviso>
      ) : (
        <p className="text-[15px]">Transfiere <strong>{dineroCorto(o.total_cents)}</strong> y escribe <strong className="whitespace-nowrap">{o.number}</strong> en el concepto.{o.payment_due_at && <> Apartamos tus artículos hasta esta fecha: <strong>{fechaHora(o.payment_due_at)}</strong></>}</p>
      )}
      {c?.estado === "rechazado" && <Aviso tipo="error">No pudimos validar el comprobante. {c.motivo}</Aviso>}
      {o.cuentas && c?.estado !== "en_revision" && (
        <div className="space-y-2">
          {o.cuentas.ejemplo && <Aviso>EJEMPLO: la tienda aún no ha configurado sus cuentas. No transfieras.</Aviso>}
          {o.cuentas.lista.map((x, i) => (
            <dl key={i} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-2xl bg-suave p-4 text-[15px]">
              {([["Banco", x.banco], ["Tipo", x.tipo], ["Número", x.numero], ["Titular", x.titular]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-gris">{k}</dt><dd className="break-all font-semibold">{v}</dd></div>)}
            </dl>
          ))}
        </div>
      )}
      {c && <Suspense fallback={<span className="block h-11" />}><VerComprobante ruta={c.ruta} /></Suspense>}
      <SubirComprobante numero={o.number} clave={clave} otro={Boolean(c)} />
    </Seccion>
  );
}
/** Aparte: si el almacenamiento tarda, el estado del pedido se ve igual. */
async function VerComprobante({ ruta }: { ruta: string }) {
  const enlace = await enlaceTemporal("comprobantes", ruta);
  return enlace && <a href={enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Ver el comprobante enviado</a>;
}
