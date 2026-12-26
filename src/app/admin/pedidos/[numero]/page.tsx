import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Phone, Printer } from "lucide-react";
import { asignarRepartidor, cambiarAlmacen, cambiarEstado, crearDevolucion, entregarDesdePanel, fallarDesdePanel, guardarComision, guardarEnvio, marcarReembolso, permitirAlRecibir } from "@/acciones/panel/pedidos";
import { BotonAviso } from "@/components/admin/avisar";
import { Casilla, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { ESTADO_DEVOLUCION, ESTADO_PAGO, ESTADO_TRASLADO, EstadoPedido, METODO_PAGO } from "@/components/admin/estado";
import { FormAccion } from "@/components/admin/formulario";
import { SeccionJuyendo } from "@/components/admin/seccion-juyendo";
import { Totales } from "@/components/tienda/totales";
import { Aviso, BotonEnlace, Etiqueta } from "@/components/ui/basicos";
import { EMPRESAS_ENVIO, MOTIVOS_CANCELAR, MOTIVOS_DEVOLUCION, MOTIVOS_DEVUELTO, MOTIVOS_FALLO } from "@/lib/opciones";
import { almacenes, equipoDe } from "@/lib/admin";
import { PLANTILLAS, type Plantilla } from "@/lib/avisos";
import { dinero, ESTADO_PEDIDO, fechaHora, METODO_ENVIO, telefono } from "@/lib/formato";
import { enlaceMapa } from "@/lib/mapa";
import { pedidoPanel, type PedidoPanel } from "@/lib/pedido-panel";
import { TIPOS_FISCALES, type TipoFiscal } from "@/lib/validacion";
import { paraCampoPesos } from "@/lib/validacion-panel";

export const instant = false;
type Props = PageProps<"/admin/pedidos/[numero]">;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Pedido ${(await params).numero}` };
}

export default async function DetallePedido({ params }: Props) {
  const o = await pedidoPanel((await params).numero);
  const [repartidores, bodegas] = await Promise.all([equipoDe("repartidor", "admin"), almacenes()]);
  const abierto = !["entregado", "cancelado", "devuelto"].includes(o.status);
  const sinDespachar = ["pago_pendiente", "recibido", "confirmado", "preparando"].includes(o.status);
  const id = { pedido: o.id };
  const aviso = { numero: o.number, nombre: o.contact_name, telefono: o.contact_phone, total: dinero(o.total_cents) };
  const conJuyendo = o.juyendo !== null && ["creando", "pendiente", "confirmado"].includes(o.juyendo.state);
  const mapa = enlaceMapa(o, o.municipalities?.name);
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/pedidos", texto: "Pedidos" }} titulo={<span className="flex flex-wrap items-center gap-3">{o.number} <EstadoPedido estado={o.status} />{o.price_kind === "mayor" && <Etiqueta>Al por mayor</Etiqueta>}</span>}>
        <BotonEnlace variante="borde" href={`/admin/pedidos/${o.number}/hoja`}><Printer aria-hidden className="size-5" /> Hoja y etiqueta</BotonEnlace>
      </Encabezado>

      <div className="grid gap-6 xl:grid-cols-[1fr_400px] xl:items-start">
        <div className="min-w-0 space-y-6">
          <Siguiente o={o} />

          <Seccion titulo="Artículos">
            <ul className="space-y-3 text-[15px]">
              {o.order_items.map((i) => (
                <li key={i.id} className="flex justify-between gap-4">
                  <span className="min-w-0"><span className="block font-medium">{i.product_name}{i.variant_name !== "Única" && `, ${i.variant_name}`}</span><span className="break-words text-sm text-gris">{i.sku}. {i.quantity} × {dinero(i.unit_price_cents)}</span></span>
                  <strong className="whitespace-nowrap">{dinero(i.line_total_cents)}</strong>
                </li>
              ))}
            </ul>
            <div className="border-t border-borde pt-4"><Totales decimales q={{ subtotal: o.subtotal_cents, descuento: o.discount_cents, envio: o.shipping_cents, recargoPeso: 0, itbis: o.itbis_cents, total: o.total_cents }} /></div>
            {o.fiscal_requested && <Aviso>Pidió comprobante: {TIPOS_FISCALES[o.fiscal_requested as TipoFiscal]}, {o.fiscal_name}, {o.fiscal_tax_id}. Emítelo en Alanube.</Aviso>}
          </Seccion>

          {o.cuentas && !["pago_pendiente", "recibido", "cancelado", "devuelto"].includes(o.status) && (
            <Seccion titulo="Ganancia del pedido">
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-[15px]">
                <dt>Venta sin ITBIS</dt><dd className="text-right">{dinero(o.total_cents - o.itbis_cents)}</dd>
                <dt>Costo de los artículos</dt><dd className="text-right">{dinero(-o.cuentas.costo)}</dd>
                <dt>Envío que pagas tú</dt><dd className="text-right">{o.cuentas.envioAnotado ? dinero(-o.cuentas.envio) : "Sin anotar"}</dd>
                <dt>Comisiones</dt><dd className="text-right">{o.cuentas.comision === null ? "Sin anotar" : dinero(-o.cuentas.comision || 0)}</dd>
                <dt className="font-bold">Ganancia</dt><dd className="text-right font-bold">{dinero(o.cuentas.ganancia)}</dd>
              </dl>
              <FormAccion accion={guardarComision} boton="Guardar comisión" variante="borde" ocultos={{ pago: o.pago.id }}>
                <Entrada name="comision" etiqueta="Comisión por cobrar (RD$)" inputMode="decimal" defaultValue={paraCampoPesos(o.cuentas.comision)} ayuda="Lo que te descuenta el banco o el mensajero. Vacío si no hubo." />
              </FormAccion>
              {o.cuentas.sinCosto > 0 && <p className="text-sm font-medium text-error">{o.cuentas.sinCosto} artículos no tenían costo registrado al vender.</p>}
            </Seccion>
          )}

          {o.status === "entregado" && (
            <Seccion titulo="Registrar devolución">
              <FormAccion accion={crearDevolucion} boton="Registrar devolución" variante="borde" limpiar>
                <Selector name="articulo" etiqueta="Artículo">{o.order_items.map((i) => <option key={i.id} value={i.id}>{i.product_name}, {i.variant_name} ({i.quantity})</option>)}</Selector>
                <div className="grid gap-4 sm:grid-cols-[120px_1fr]"><Entrada name="cantidad" etiqueta="Cantidad" inputMode="numeric" defaultValue="1" /><EntradaLista opciones={MOTIVOS_DEVOLUCION} name="motivo" etiqueta="Motivo" maxLength={300} /></div>
              </FormAccion>
            </Seccion>
          )}
          {o.returns.length > 0 && (
            <Seccion titulo="Devoluciones">
              <ul className="space-y-2 text-[15px]">{o.returns.map((r) => <li key={r.id}>{r.quantity} × {o.order_items.find((i) => i.id === r.order_item_id)?.product_name}. {r.reason}. <strong>{ESTADO_DEVOLUCION[r.status]}</strong></li>)}</ul>
              <Link href="/admin/devoluciones" className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Revisar devoluciones</Link>
            </Seccion>
          )}

          <Seccion titulo="Historial">
            <ol className="space-y-3 text-[15px]">
              {o.order_status_history.map((h) => (
                <li key={h.id}><strong>{ESTADO_PEDIDO[h.to_status]}</strong><span className="block text-sm text-gris">{fechaHora(h.created_at)}, {h.changed_by ? (o.personas.get(h.changed_by) ?? "cliente") : "cliente o sistema"}{h.note && `. ${h.note}`}</span></li>
              ))}
            </ol>
          </Seccion>
        </div>

        <div className="min-w-0 space-y-6">
          <Seccion titulo="Cliente y entrega">
            <div className="text-[15px] leading-6">
              <p className="font-semibold">{o.contact_name}</p>
              {o.businesses && <p>{o.businesses.name}, RNC o cédula {o.businesses.tax_id}</p>}
              <p>{o.street} {o.house_number}, {o.sector}, {o.municipalities?.name}, {o.provinces?.name}</p>
              <p className="text-gris">{o.reference}</p>
              <p className="mt-2">{METODO_ENVIO[o.shipping_method]}.{o.shipping_method !== "juyendo" && ` Zona: ${o.shipping_zones?.name ?? "eliminada"}`}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`tel:+1${o.contact_phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-suave px-4 text-[15px] font-medium hover:bg-borde"><Phone aria-hidden className="size-4" /> {telefono(o.contact_phone)}</a>
              <a href={mapa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-suave px-4 text-[15px] font-medium hover:bg-borde"><MapPin aria-hidden className="size-4" /> Mapa</a>
            </div>
            {o.admin && o.user_id && <Link href={`/admin/clientes/${o.user_id}`} className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Ver cliente</Link>}
            {o.alRecibirBloqueado && (
              <div className="space-y-3"><Aviso tipo="error">Rechazó una entrega: no puede pagar al recibir.</Aviso>
                <FormAccion accion={permitirAlRecibir} boton="Volver a permitirlo" variante="borde" confirmar="¿Permitir que pague al recibir otra vez?" ocultos={{ bloquear: "no", usuario: o.user_id ?? "", telefono: o.contact_phone }} />
              </div>
            )}
          </Seccion>

          <Seccion titulo="Pago">
            <p className="flex flex-wrap items-center gap-2 text-[15px]">{METODO_PAGO[o.pago.method_code]} <Etiqueta tono={o.pago.status === "aprobado" ? "exito" : "neutro"}>{ESTADO_PAGO[o.pago.status]}</Etiqueta></p>
            {o.porCobrar > 0 && abierto && <p className="text-[15px]">Cobrar al entregar: <strong>{dinero(o.porCobrar)}</strong></p>}
            {o.admin && o.pago.status === "en_revision" && <BotonEnlace href="/admin/pagos" className="w-full">Revisar comprobante</BotonEnlace>}
            {o.admin && o.pago.status === "aprobado" && (o.status === "cancelado" || o.status === "devuelto") && (
              <FormAccion accion={marcarReembolso} boton="Ya devolví el dinero" variante="borde" confirmar="Esto solo deja constancia; no mueve dinero. ¿Ya lo devolviste?" ocultos={{ pago: o.pago.id }} />
            )}
          </Seccion>

          <Seccion titulo="Avisar por WhatsApp">
            <div className="grid gap-2">{(o.status === "entregado" ? ["entrega"] : ["despachado", "en_camino", "intento_fallido"].includes(o.status) ? ["despacho"] : abierto ? ["confirmar"] : []).map((p) => <BotonAviso key={p} pedido={o.id} plantilla={p as Plantilla} datos={aviso} />)}</div>
            {!abierto && o.status !== "entregado" && <p className="text-[15px] text-gris">El pedido está cerrado.</p>}
            {o.avisos.length > 0 && <ul className="text-sm text-gris">{o.avisos.map((a, i) => <li key={i}>{PLANTILLAS[a.template as Plantilla]}: abierto {fechaHora(a.created_at)}</li>)}</ul>}
          </Seccion>

          <Seccion titulo="Almacén y repartidor">
            <p className="text-[15px]">Sale de <strong>{o.warehouses?.name}</strong></p>
            {o.traslados.filter((t) => t.status !== "cancelado").map((t) => <Aviso key={t.id} tipo={t.status === "recibido" ? "exito" : "error"}>Traslado de {t.from?.name} a {t.to?.name}: {ESTADO_TRASLADO[t.status].toLowerCase()}. {t.status !== "recibido" && <Link href="/admin/inventario/traslados" className="underline underline-offset-4">Abrir traslados</Link>}</Aviso>)}
            {sinDespachar && bodegas.length > 1 && (
              <FormAccion accion={cambiarAlmacen} boton="Cambiar almacén" variante="borde" ocultos={id}>
                <Selector name="almacen" etiqueta="Otro almacén" defaultValue={bodegas.find((b) => b.id !== o.warehouse_id)?.id}>{bodegas.filter((b) => b.id !== o.warehouse_id || o.needs_transfer).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Selector>
              </FormAccion>
            )}
            {abierto ? (
              <FormAccion key={o.courier_id ?? ""} accion={asignarRepartidor} boton="Guardar repartidor" variante="borde" ocultos={id}>
                <Selector name="repartidor" etiqueta="Repartidor" defaultValue={o.courier_id ?? ""} ayuda={repartidores.some((r) => r.id !== o.courier_id) ? undefined : "Agrega repartidores en Equipo y roles."}>
                  <option value="">Sin asignar</option>{repartidores.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </Selector>
              </FormAccion>
            ) : o.courier_id && <p className="text-[15px]">Repartidor: {o.personas.get(o.courier_id)}</p>}
          </Seccion>

          <SeccionJuyendo o={o} aviso={aviso} />
          {!conJuyendo && <Seccion titulo="Envío y guía">
            <FormAccion accion={guardarEnvio} boton="Guardar envío" variante="borde" ocultos={id}>
              <EntradaLista opciones={EMPRESAS_ENVIO} name="empresa" etiqueta="Empresa de envío" defaultValue={o.envio?.carrier_name ?? ""} maxLength={80} />
              <Entrada name="numero" etiqueta="Número de guía" defaultValue={o.envio?.tracking_number ?? ""} maxLength={80} />
              <Entrada name="enlace" etiqueta="Enlace de rastreo" type="url" placeholder="https://" defaultValue={o.envio?.tracking_url ?? ""} />
              {o.admin && <Entrada name="costo" etiqueta="Lo que pagas tú por el envío (RD$)" inputMode="decimal" defaultValue={o.cuentas?.envioAnotado ? paraCampoPesos(o.cuentas.envio) : ""} />}
            </FormAccion>
          </Seccion>}
          {(o.envio?.received_by || o.envio?.failure_reason) && (
            <Seccion titulo="Constancia de entrega">
              {o.envio.received_by && <p className="text-[15px]">Recibió: <strong>{o.envio.received_by}</strong></p>}
              {o.envio.failure_reason && <p className="text-[15px]">Último intento fallido: {o.envio.failure_reason}</p>}
              {o.foto && <a href={o.foto} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Ver foto de la entrega</a>}
            </Seccion>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lo que toca hacer ahora con el pedido. */
function Siguiente({ o }: { o: PedidoPanel }) {
  const id = { pedido: o.id };
  const paso = ({ recibido: ["confirmado", "Confirmar pedido"], confirmado: ["preparando", "Empezar a preparar"], preparando: ["despachado", "Marcar despachado"], despachado: ["en_camino", "Marcar en camino"], intento_fallido: ["en_camino", "Intentar otra vez"] } as Record<string, [string, string]>)[o.status];
  const cancela = ["pago_pendiente", "recibido", "confirmado", "preparando"].includes(o.status) && (o.admin || o.pago.status !== "aprobado");
  const devuelve = ["despachado", "intento_fallido", "entregado"].includes(o.status);
  if (o.status === "cancelado" || o.status === "devuelto") return null;
  return (
    <Seccion titulo="Siguiente paso" className="border-tinta">
      {o.status === "pago_pendiente" && <Aviso>{o.pago.status === "en_revision" ? "El cliente ya subió su comprobante. Falta aprobarlo." : `Esperando la transferencia${o.payment_due_at ? ` hasta el ${fechaHora(o.payment_due_at)}` : ""}`}</Aviso>}
      {o.status === "preparando" && o.needs_transfer && <Aviso tipo="error">Falta recibir el traslado antes de despachar.</Aviso>}
      {paso && !(o.status === "preparando" && o.needs_transfer) && <FormAccion key={o.status} accion={cambiarEstado} boton={paso[1]} ocultos={{ ...id, estado: paso[0] }} ancho />}
      {o.status === "en_camino" && (
        <div className="grid gap-6 sm:grid-cols-2">
          <FormAccion accion={entregarDesdePanel} boton="Marcar entregado" ocultos={id} confirmar={o.porCobrar ? `¿Confirmas que se cobraron ${dinero(o.porCobrar)}?` : undefined}><Entrada name="recibe" etiqueta="Quién recibió" maxLength={120} /></FormAccion>
          <FormAccion accion={fallarDesdePanel} boton="Intento fallido" variante="borde" ocultos={id}><EntradaLista opciones={MOTIVOS_FALLO} name="motivo" etiqueta="Motivo" maxLength={300} ayuda="El cliente lo verá en su pedido." /><Casilla name="rechazo" etiqueta="El cliente rechazó el pedido" /></FormAccion>
        </div>
      )}
      {o.status === "entregado" && <p className="text-[15px]">Pedido entregado. No queda nada por hacer.</p>}
      {(cancela || devuelve) && (
        <details className="border-t border-borde pt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium text-error">{cancela ? "Cancelar pedido" : "Marcar todo como devuelto"}</summary>
          <FormAccion className="pt-3" accion={cambiarEstado} boton={cancela ? "Cancelar pedido" : "Marcar devuelto"} variante="negro" ocultos={{ ...id, estado: cancela ? "cancelado" : "devuelto" }} confirmar={cancela ? "Se libera la existencia apartada y no se puede deshacer." : "Los artículos quedan por revisar; no entran a existencia hasta que confirmes que están buenos."}>
            <EntradaLista opciones={cancela ? MOTIVOS_CANCELAR : MOTIVOS_DEVUELTO} name="nota" etiqueta="Motivo" maxLength={300} ayuda="El cliente lo verá en su pedido." />
          </FormAccion>
        </details>
      )}
    </Seccion>
  );
}
