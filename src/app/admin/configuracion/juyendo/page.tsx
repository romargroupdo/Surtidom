import type { Metadata } from "next";
import { guardarRecogida } from "@/acciones/panel/juyendo";
import { Encabezado, Seccion } from "@/components/admin/campos";
import { CamposRecogida } from "@/components/admin/campos-recogida";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Etiqueta } from "@/components/ui/basicos";
import { almacenes, leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, telefono } from "@/lib/formato";
import { enPruebas, saldoJuyendo, secretoJuyendo, tokenJuyendo } from "@/lib/juyendo";
import { SITIO } from "@/lib/sitio";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Juyendo" };
export const instant = false;

export default async function Juyendo() {
  await exigirRol("admin");
  const conectado = tokenJuyendo() !== null, avisos = secretoJuyendo() !== null;
  const db = await clienteSesion();
  const [saldo, bodegas, puntos, admins] = await Promise.all([conectado ? saldoJuyendo() : null, almacenes(), db.from("juyendo_pickups").select("*"),
    db.from("staff_members").select("user_id").eq("role", "admin").eq("is_active", true)]);
  const por = new Map(leer(puntos).map((p) => [p.warehouse_id, p]));
  const perfiles = leer(await clienteSecreto().from("profiles").select("full_name, phone").in("id", leer(admins).map((a) => a.user_id)).order("full_name"));
  const personas = [...new Map(perfiles.filter((x) => x.full_name.trim().length > 1).map((x) => [x.full_name, { valor: x.full_name, detalle: x.phone ? telefono(x.phone) : undefined, telefono: x.phone ?? "" }])).values()];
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
              <CamposRecogida personas={personas} provincia={b.provinces?.name} punto={{
                nombre: p?.sender_name ?? "", telefono: p?.sender_phone ?? "", documento: p?.sender_document ?? "", ubicacion: p ? `${p.latitude}, ${p.longitude}` : "", direccion: p?.address ?? "", indicaciones: p?.instructions ?? "",
              }} />
            </FormAccion>
          </Seccion>
        );
      })}
    </div>
  );
}
