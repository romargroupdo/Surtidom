import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormularioDireccion } from "@/components/tienda/formulario-direccion";
import { MarcoCuenta } from "@/components/tienda/marco-cuenta";
import { EsqueletoPagina } from "@/components/ui/basicos";
import { exigirUsuario } from "@/lib/auth";
import { cobertura } from "@/lib/catalogo";
import { misDirecciones } from "@/lib/direcciones";
import { telefono } from "@/lib/formato";
import { ajustesTienda } from "@/lib/juyendo";

export const metadata: Metadata = { title: "Dirección" };

export default function EditarDireccion({ params }: PageProps<"/cuenta/direcciones/[id]">) {
  return <MarcoCuenta titulo="Dirección"><Suspense fallback={<EsqueletoPagina />}><Contenido params={params} /></Suspense></MarcoCuenta>;
}
async function Contenido({ params }: Pick<PageProps<"/cuenta/direcciones/[id]">, "params">) {
  const { id } = await params;
  const u = await exigirUsuario("/cuenta/direcciones");
  const [zonas, juyendo] = await Promise.all([cobertura(), ajustesTienda().then(Boolean)]);
  if (id === "nueva") return <FormularioDireccion juyendo={juyendo} cobertura={zonas} inicial={{ telefono: telefono(u.telefono) }} />;
  const d = (await misDirecciones(u.id)).find((x) => x.id === id) ?? notFound();
  return <FormularioDireccion juyendo={juyendo} cobertura={zonas} inicial={{ ...d, telefono: telefono(d.telefono), latitud: d.latitud?.toString(), longitud: d.longitud?.toString() }} />;
}
