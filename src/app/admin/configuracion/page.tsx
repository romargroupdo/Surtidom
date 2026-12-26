import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { guardarAjuste } from "@/acciones/panel/ajustes";
import { Casilla, Columnas, Encabezado, Entrada, Lista, Seccion } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { EditorCuentas } from "@/components/admin/cuentas";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Etiqueta } from "@/components/ui/basicos";
import { HORAS, MINIMOS, MONTOS } from "@/lib/opciones";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { paraCampoPesos } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Configuración" };
export const instant = false;

export default async function Configuracion() {
  await exigirRol("admin");
  const db = await clienteSesion();
  const [a, h] = await Promise.all([db.from("store_settings").select("key, value, is_example"), db.from("help_pages").select("slug, title, is_draft").order("sort_order")]);
  const ajuste = new Map(leer(a).map((x) => [x.key, x]));
  const ejemplo = (k: string) => ajuste.get(k)?.is_example;
  const uno = (clave: string, titulo: string, campo: ReactNode, aviso?: string) => (
    <Seccion titulo={<span className="flex flex-wrap items-center gap-2">{titulo}{ejemplo(clave) && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</span>}>
      {ejemplo(clave) && aviso && <Aviso>{aviso}</Aviso>}
      <FormAccion accion={guardarAjuste} boton="Guardar" variante="borde" ocultos={{ clave }}>{campo}</FormAccion>
    </Seccion>
  );
  const valor = (k: string) => ajuste.get(k)?.value;
  return (
    <div className="space-y-6">
      <Encabezado titulo="Configuración" />
      <Columnas>
      <div className="space-y-6">
      {uno("whatsapp", "WhatsApp de la tienda", <Entrada name="valor" etiqueta="Número" type="tel" inputMode="tel" defaultValue={ejemplo("whatsapp") ? "" : String(valor("whatsapp"))} />, "El botón de WhatsApp está oculto hasta que pongas tu número.")}
      <Seccion titulo={<span className="flex flex-wrap items-center gap-2">Cuentas bancarias{ejemplo("cuentas_bancarias") && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</span>}>
        {ejemplo("cuentas_bancarias") && <Aviso>La tienda pide no transferir hasta que pongas tus cuentas reales.</Aviso>}
        <EditorCuentas inicial={ejemplo("cuentas_bancarias") ? [] : (valor("cuentas_bancarias") as { banco: string; tipo: string; numero: string; titular: string }[])} />
      </Seccion>
      </div>
      <div className="grid gap-6 2xl:grid-cols-2">
      {uno("horas_para_transferir", "Plazo de la transferencia", <EntradaLista opciones={HORAS} name="valor" etiqueta="Horas para subir el comprobante" inputMode="numeric" defaultValue={String(valor("horas_para_transferir"))} ayuda="Al vencer sin comprobante, el pedido se cancela solo." />)}
      {uno("minimo_mayor_centavos", "Pedido mínimo al por mayor", <EntradaLista opciones={MONTOS(1000, 2000, 3000, 5000, 10000)} name="valor" etiqueta="Monto (RD$)" inputMode="decimal" defaultValue={paraCampoPesos(Number(valor("minimo_mayor_centavos")))} ayuda="Por debajo, el negocio paga al detalle." />)}
      {uno("existencia_baja", "Aviso de pocas unidades", <EntradaLista opciones={MINIMOS} name="valor" etiqueta="Mostrar «Quedan pocas» desde" inputMode="numeric" defaultValue={String(valor("existencia_baja"))} />)}
      {uno("envio_itbis", "ITBIS del envío", <Casilla name="valor" etiqueta="El precio del envío incluye ITBIS. Confírmalo con tu contador." defaultChecked={valor("envio_itbis") === true} />)}
      <Seccion titulo="Mensajería" className="2xl:col-span-2"><Lista><li><Link href="/admin/configuracion/juyendo" className="flex min-h-14 items-center justify-between gap-3 px-4 hover:bg-suave">Juyendo: conexión y puntos de recogida</Link></li></Lista></Seccion>
      </div>
      </Columnas>
      <Seccion titulo="Textos de ayuda">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{leer(h).map((p) => <li key={p.slug}><Link href={`/admin/configuracion/ayuda/${p.slug}`} className="flex h-full min-h-14 items-center justify-between gap-3 rounded-2xl border border-borde px-4 py-2 hover:bg-suave">{p.title}{p.is_draft && <Etiqueta>BORRADOR</Etiqueta>}</Link></li>)}</ul>
      </Seccion>
    </div>
  );
}
