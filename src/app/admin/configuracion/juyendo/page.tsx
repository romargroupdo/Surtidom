import type { Metadata } from "next";
import { guardarRecogida } from "@/acciones/panel/juyendo";
import { Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Etiqueta } from "@/components/ui/basicos";
import { almacenes, leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero } from "@/lib/formato";
import { enPruebas, saldoJuyendo, secretoJuyendo, tokenJuyendo } from "@/lib/juyendo";
import { SITIO } from "@/lib/sitio";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Juyendo" };
export const instant = false;

export default async function Juyendo() {
  await exigirRol("admin");
  const conectado = tokenJuyendo() !== null, avisos = secretoJuyendo() !== null;
  const [saldo, bodegas, puntos] = await Promise.all([conectado ? saldoJuyendo() : null, almacenes(), (await clienteSesion()).from("juyendo_pickups").select("*")]);
  const por = new Map(leer(puntos).map((p) => [p.warehouse_id, p]));
  return (
    <div className="max-w-3xl space-y-6">
      <Encabezado volver={{ href: "/admin/configuracion", texto: "Configuración" }} titulo="Juyendo" />
      <Seccion titulo={<span className="flex flex-wrap items-center gap-2">Conexión{conectado && enPruebas() && <Etiqueta tono="amarillo">PRUEBA</Etiqueta>}</span>}>
        {!saldo ? <Aviso>Juyendo no está conectado. Falta <strong>JUYENDO_TOKEN</strong> en Vercel.</Aviso>
          : "mensaje" in saldo ? <Aviso tipo="error">{saldo.mensaje}</Aviso>
          : <><Aviso tipo="exito">{enPruebas() ? "Conectado en modo de pruebas: los envíos son simulados y no se cobran." : "Conectado. Los envíos son reales y se descuentan de tu saldo."}</Aviso>
              <p className="text-[15px]">Saldo disponible: <strong>{dinero(saldo.disponible)}</strong></p>
              {(saldo.bajo || !saldo.permite) && !enPruebas() && <Aviso tipo="error">Tu saldo está bajo. Recárgalo en Juyendo para seguir enviando.</Aviso>}</>}
      </Seccion>
      <Seccion titulo="Avisos de estado">
        {avisos ? <Aviso tipo="exito">El secreto está puesto. Los pedidos cambian de estado cuando Juyendo avisa.</Aviso> : <Aviso>Falta <strong>JUYENDO_WEBHOOK_SECRET</strong> en Vercel. Mientras tanto, usa «Actualizar estado» en cada pedido.</Aviso>}
        <p className="text-[15px]">Dirección para el webhook en Juyendo: <strong className="break-all">{SITIO}/api/juyendo</strong></p>
      </Seccion>
      {bodegas.map((b) => {
        const p = por.get(b.id);
        return (
          <Seccion key={b.id} titulo={`Punto de recogida: ${b.name}`}>
            <FormAccion accion={guardarRecogida} boton="Guardar" variante="borde" ocultos={{ almacen: b.id }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Entrada name="nombre" etiqueta="Quién entrega el paquete" maxLength={120} defaultValue={p?.sender_name} /><Entrada name="telefono" etiqueta="Teléfono" type="tel" inputMode="tel" defaultValue={p?.sender_phone} />
                <Entrada name="documento" etiqueta="Su cédula o pasaporte" maxLength={25} autoComplete="off" defaultValue={p?.sender_document} />
                <Entrada name="ubicacion" etiqueta="Ubicación" maxLength={2000} autoComplete="off" defaultValue={p ? `${p.latitude}, ${p.longitude}` : ""} ayuda="Como 19.2221, -70.5296, o un enlace largo de Google Maps." />
              </div>
              <Entrada name="direccion" etiqueta="Dirección" maxLength={255} defaultValue={p?.address} />
              <Entrada name="indicaciones" etiqueta="Indicaciones para el mensajero (opcional)" maxLength={255} defaultValue={p?.instructions} />
            </FormAccion>
          </Seccion>
        );
      })}
    </div>
  );
}
