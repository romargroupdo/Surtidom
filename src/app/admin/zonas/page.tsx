import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado, Lista } from "@/components/admin/campos";
import { Aviso, BotonEnlace, Etiqueta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, METODO_ENVIO } from "@/lib/formato";
import { ajustesTienda } from "@/lib/juyendo";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Zonas y tarifas" };
export const instant = false;

export default async function Zonas() {
  await exigirRol("admin");
  const db = await clienteSesion();
  const [z, m] = await Promise.all([db.from("shipping_zones").select("id, name, cost_cents, min_days, max_days, method, allows_cod, is_active, is_example, shipping_zone_areas(municipality_code, sector)").order("cost_cents"), db.from("municipalities").select("*", { count: "exact", head: true })]);
  const juyendo = await ajustesTienda();
  const filas = leer(z), cubiertos = new Set(filas.filter((x) => x.is_active).flatMap((x) => x.shipping_zone_areas.filter((a) => !a.sector).map((a) => a.municipality_code))).size;
  return (
    <div className="space-y-6">
      <Encabezado titulo="Zonas y tarifas"><BotonEnlace href="/admin/zonas/nueva">Nueva zona</BotonEnlace></Encabezado>
      {juyendo && <Aviso>Ahora la tienda cobra todos los envíos con la tarifa de Juyendo y estas zonas no se usan. <Link href="/admin/configuracion/juyendo" className="font-semibold underline underline-offset-4">Cambiarlo</Link></Aviso>}
      {!juyendo && <Aviso>Cubres {cubiertos} de {m.count} municipios. En los demás, el cliente recibe el aviso antes de pagar.</Aviso>}
      <Lista>{filas.map((x) => (
        <li key={x.id}><Link href={`/admin/zonas/${x.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 hover:bg-suave">
          <span><span className="flex flex-wrap items-center gap-2"><strong>{x.name}</strong>{!x.is_active && <Etiqueta tono="error">Inactiva</Etiqueta>}{x.is_example && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</span><span className="text-sm text-gris">{METODO_ENVIO[x.method]}, {x.min_days} a {x.max_days} días. {x.shipping_zone_areas.length} lugares. {x.allows_cod ? "Acepta" : "No acepta"} pago al recibir</span></span><strong>{dinero(x.cost_cents)}</strong>
        </Link></li>
      ))}</Lista>
    </div>
  );
}
