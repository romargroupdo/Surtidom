import Link from "next/link";
import { Printer } from "lucide-react";
import { actualizarJuyendo } from "@/acciones/panel/juyendo";
import { BotonAviso } from "@/components/admin/avisar";
import { Seccion } from "@/components/admin/campos";
import { CancelarJuyendo, EnviarJuyendo } from "@/components/admin/enviar-juyendo";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Etiqueta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { fechaHora } from "@/lib/formato";
import { enPruebas, tokenJuyendo } from "@/lib/juyendo";
import { esquemaCotizado } from "@/lib/juyendo-datos";
import type { PedidoPanel } from "@/lib/pedido-panel";
import { clienteSesion } from "@/lib/supabase/server";

const FINALES = ["entregado", "devuelto", "cancelada"];
/** Envío del pedido con Juyendo: crear, imprimir la etiqueta, seguir y cancelar. */
export async function SeccionJuyendo({ o, aviso }: { o: PedidoPanel; aviso: Parameters<typeof BotonAviso>[0]["datos"] }) {
  const j = o.juyendo, conectado = tokenJuyendo() !== null;
  if (j && ["creando", "pendiente", "confirmado"].includes(j.state)) {
    return (
      <Seccion titulo={<span className="flex flex-wrap items-center gap-2">Envío con Juyendo{j.is_test && <Etiqueta tono="amarillo">PRUEBA</Etiqueta>}</span>}>
        {j.code ? (
          <div className="text-[15px]"><p>Código: <strong>{j.code}</strong></p><p>Estado: <strong>{j.status_name ?? "Orden creada"}</strong></p>{j.status_at && <p className="text-sm text-gris">{fechaHora(j.status_at)}</p>}{j.reason && <p className="text-gris">{j.reason}</p>}</div>
        ) : <Aviso>{j.state === "creando" ? "No recibimos respuesta de Juyendo. Comprueba si llegó a crearlo antes de seguir." : "Juyendo recibió el envío y falta que lo confirme."}</Aviso>}
        {j.code && !FINALES.includes(j.status ?? "") && <a href={`/admin/pedidos/${o.number}/etiqueta-juyendo`} target="_blank" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-amarillo px-5 font-semibold hover:bg-[#f5c400]"><Printer aria-hidden className="size-5" /> Imprimir etiqueta</a>}
        <FormAccion accion={actualizarJuyendo} boton={j.code ? "Actualizar estado" : "Comprobar"} variante="borde" ocultos={{ pedido: o.id }} />
        {o.admin && j.code && !FINALES.includes(j.status ?? "") && <CancelarJuyendo pedido={o.id} />}
      </Seccion>
    );
  }
  if (o.shipping_method === "juyendo" && ["pago_pendiente", "recibido"].includes(o.status)) return <Seccion titulo="Envío con Juyendo"><p className="text-[15px]">El cliente pidió envío con Juyendo. Cuando el pago esté aprobado, un administrador lo verifica y lo acepta aquí.</p></Seccion>;
  if (o.shipping_method === "juyendo" && conectado && !o.admin && ["confirmado", "preparando"].includes(o.status)) return <Seccion titulo="Envío con Juyendo"><p className="text-[15px]">Falta que un administrador verifique y acepte el envío. Hasta entonces no se puede despachar.</p></Seccion>;
  if (!conectado || !o.admin || !["confirmado", "preparando"].includes(o.status)) return null;
  const db = await clienteSesion();
  const [recogida, pesos, recibe] = await Promise.all([
    db.from("juyendo_pickups").select("warehouse_id").eq("warehouse_id", o.warehouse_id),
    db.from("order_items").select("quantity, product_variants(weight_grams)").eq("order_id", o.id),
    db.from("order_recipients").select("document").eq("order_id", o.id).maybeSingle(),
  ]);
  if (recibe.error) throw new Error("No se pudo leer quién recibe", { cause: recibe.error });
  const cotizado = esquemaCotizado.safeParse(o.carrier_quote).data ?? null, caja = cotizado?.paquete;
  const gramos = leer(pesos).reduce((s, i) => s + i.quantity * (i.product_variants?.weight_grams ?? 0), 0);
  const cedula = recibe.data?.document ?? [o.fiscal_tax_id, o.businesses?.tax_id].find((d) => d?.length === 11) ?? "";
  return (
    <Seccion titulo={<span className="flex flex-wrap items-center gap-2">Envío con Juyendo{enPruebas() && <Etiqueta tono="amarillo">PRUEBA</Etiqueta>}</span>}>
      {j?.state === "rechazado" && <Aviso tipo="error">Juyendo rechazó el envío anterior{j.reason ? `: ${j.reason}` : "."}</Aviso>}
      {j?.state === "cancelado" && <p className="text-[15px] text-gris">El envío anterior{j.code && `, ${j.code},`} se canceló.</p>}
      {o.porCobrar > 0 ? <p className="text-[15px]">Este pedido se paga al recibir y Juyendo no cobra al entregar. Envíalo con tu repartidor.</p>
        : o.needs_transfer ? <p className="text-[15px]">Primero hay que recibir el traslado en {o.warehouses?.name}.</p>
        : !leer(recogida).length ? <p className="text-[15px]">Falta decir dónde recoge el mensajero en {o.warehouses?.name}. <Link href="/admin/configuracion/juyendo" className="inline-flex min-h-11 items-center underline underline-offset-4">Poner punto de recogida</Link></p>
        : <>
            {cotizado && <Aviso>Verifica los datos y las medidas del paquete ya cerrado. El envío no existe en Juyendo hasta que lo aceptes.</Aviso>}
            <BotonAviso pedido={o.id} plantilla="datos" datos={aviso} />
            <EnviarJuyendo pedido={o.id} documento={cedula} ubicacion={o.latitude != null && o.longitude != null ? `${o.latitude}, ${o.longitude}` : ""} provincia={o.provinces?.name} pagado={cotizado ? o.shipping_cents : null} medidas={{ peso: String(caja?.peso ?? (gramos ? gramos / 1000 : "")), largo: String(caja?.largo ?? ""), ancho: String(caja?.ancho ?? ""), alto: String(caja?.alto ?? "") }} declarado={o.subtotal_cents - o.discount_cents} pruebas={enPruebas()} />
          </>}
    </Seccion>
  );
}
