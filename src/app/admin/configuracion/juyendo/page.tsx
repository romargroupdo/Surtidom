import type { Metadata } from "next";
import { guardarRecogida, guardarTienda } from "@/acciones/panel/juyendo";
import { Casilla, Columnas, Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { CamposRecogida } from "@/components/admin/campos-recogida";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Etiqueta } from "@/components/ui/basicos";
import { almacenes, leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, telefono } from "@/lib/formato";
import { enPruebas, saldoJuyendo, secretoJuyendo, tokenJuyendo } from "@/lib/juyendo";
import { paraCampoPesos } from "@/lib/validacion-panel";
import { SITIO } from "@/lib/sitio";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Juyendo" };
export const instant = false;

export default async function Juyendo() {
  await exigirRol("admin");
  const conectado = tokenJuyendo() !== null, avisos = secretoJuyendo() !== null;
  const db = await clienteSesion();
  const [saldo, bodegas, puntos, admins, tienda, faltan] = await Promise.all([conectado ? saldoJuyendo() : null, almacenes(), db.from("juyendo_pickups").select("*"),
    db.from("staff_members").select("user_id").eq("role", "admin").eq("is_active", true),
    db.from("store_settings").select("value").eq("key", "juyendo_tienda").single(), db.from("product_variants").select("id, products!inner(id)", { count: "exact", head: true }).eq("is_active", true).eq("products.is_active", true).or("length_cm.is.null,weight_grams.eq.0")]);
  const t = leer(tienda).value as Partial<Record<string, number | boolean | null>>, campo = (k: string, d = "") => String(t[k] ?? d);
  const por = new Map(leer(puntos).map((p) => [p.warehouse_id, p]));
  const perfiles = leer(await clienteSecreto().from("profiles").select("full_name, phone").in("id", leer(admins).map((a) => a.user_id)).order("full_name"));
  const personas = [...new Map(perfiles.filter((x) => x.full_name.trim().length > 1).map((x) => [x.full_name, { valor: x.full_name, detalle: x.phone ? telefono(x.phone) : undefined, telefono: x.phone ?? "" }])).values()];
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/configuracion", texto: "Configuración" }} titulo="Juyendo" />
      <Columnas>
      <div className="space-y-6">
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
      </div>
      <Seccion titulo="Envíos en la tienda">
        <FormAccion accion={guardarTienda} boton="Guardar">
          <Casilla name="activo" defaultChecked={t.activo === true} etiqueta="Cobrar los envíos con la tarifa de Juyendo, en todo el país" />
          <p className="text-[15px] text-gris">El cliente ve el costo que calcula Juyendo y lo paga con su compra. Las zonas y tarifas dejan de usarse y no hay pago al recibir. El envío se crea solo cuando tú lo aceptas en el pedido.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Entrada name="min" etiqueta="Días mínimos" inputMode="numeric" defaultValue={campo("min", "1")} /><Entrada name="max" etiqueta="Días máximos" inputMode="numeric" defaultValue={campo("max", "4")} />
            <Entrada name="gratisDesde" etiqueta="Gratis desde (RD$)" inputMode="decimal" defaultValue={typeof t.gratisDesde === "number" ? paraCampoPesos(t.gratisDesde) : ""} ayuda="Opcional. Ahí el envío lo pagas tú." />
          </div>
          <fieldset><legend className="font-semibold">Paquete por defecto</legend>
            <p className="mb-3 text-sm text-gris">Para los artículos sin peso o sin medidas. {faltan.count ? `Ahora son ${faltan.count}; ponles sus medidas en Productos para cobrar lo justo.` : "Ahora todos las tienen."}</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Entrada name="peso" etiqueta="Peso (kg)" inputMode="decimal" defaultValue={campo("peso")} /><Entrada name="largo" etiqueta="Largo (cm)" inputMode="decimal" defaultValue={campo("largo")} />
              <Entrada name="ancho" etiqueta="Ancho (cm)" inputMode="decimal" defaultValue={campo("ancho")} /><Entrada name="alto" etiqueta="Alto (cm)" inputMode="decimal" defaultValue={campo("alto")} />
            </div>
          </fieldset>
        </FormAccion>
      </Seccion>
      </Columnas>
      <Columnas>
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
      </Columnas>
    </div>
  );
}
