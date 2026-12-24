import type { Metadata } from "next";
import { Suspense } from "react";
import { confirmarEnlace } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { Aviso, BotonEnlace, EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";

export const metadata: Metadata = { title: "Confirmar enlace", robots: { index: false }, referrer: "no-referrer" };

export default function Confirmar({ searchParams }: PageProps<"/auth/confirmar">) {
  return (
    <MarcoAcceso titulo="Cambia tu contraseña">
      <Suspense fallback={<EsqueletoPagina />}><Contenido searchParams={searchParams} /></Suspense>
    </MarcoAcceso>
  );
}
async function Contenido({ searchParams }: Pick<PageProps<"/auth/confirmar">, "searchParams">) {
  const { token_hash } = await searchParams;
  return typeof token_hash === "string" ? (
    <Formulario accion={confirmarEnlace} boton="Continuar" campos={[]} ocultos={{ token_hash }} />
  ) : (
    <>
      <Aviso tipo="error">El enlace no es válido.</Aviso>
      <BotonEnlace href="/recuperar">Solicitar otro</BotonEnlace>
    </>
  );
}
