import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { borrarDireccion } from "@/acciones/direcciones";
import { MarcoCuenta } from "@/components/tienda/marco-cuenta";
import { BotonEnlace, EsqueletoPagina, EstadoVacio, Etiqueta, Tarjeta } from "@/components/ui/basicos";
import { exigirUsuario } from "@/lib/auth";
import { misDirecciones } from "@/lib/direcciones";
import { telefono } from "@/lib/formato";

export const metadata: Metadata = { title: "Direcciones" };

export default function Direcciones() {
  return <MarcoCuenta titulo="Direcciones"><Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense></MarcoCuenta>;
}
async function Contenido() {
  const u = await exigirUsuario("/cuenta/direcciones");
  const lista = await misDirecciones(u.id);
  const agregar = <BotonEnlace href="/cuenta/direcciones/nueva"><Plus aria-hidden className="size-5" /> Agregar dirección</BotonEnlace>;
  if (!lista.length) return <EstadoVacio icono={MapPin} titulo="Aún no tienes direcciones" accion={agregar}>Guarda una para comprar más rápido.</EstadoVacio>;
  return (
    <div className="space-y-4">
      {lista.map((d) => (
        <Tarjeta key={d.id}>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{d.etiqueta}</h2>{d.principal && <Etiqueta tono="amarillo">Principal</Etiqueta>}</div>
          <p className="mt-1 text-[15px]">{d.calle} {d.numero}, {d.sector}, {d.nombreMunicipio}, {d.nombreProvincia}</p>
          <p className="text-[15px] text-gris">{d.referencia}</p>
          <p className="text-[15px] text-gris">{telefono(d.telefono)}</p>
          <div className="mt-2 flex gap-5 text-[15px] font-medium">
            <Link href={`/cuenta/direcciones/${d.id}`} aria-label={`Editar ${d.etiqueta}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Editar</Link>
            <form action={borrarDireccion}>
              <input type="hidden" name="id" value={d.id} />
              <button aria-label={`Borrar ${d.etiqueta}`} className="min-h-11 text-error underline underline-offset-4">Borrar</button>
            </form>
          </div>
        </Tarjeta>
      ))}
      {agregar}
    </div>
  );
}
