import type { Metadata } from "next";
import { Suspense } from "react";
import { confirmarCorreo, confirmarEnlace } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { Aviso, BotonEnlace, EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";

export const metadata: Metadata = { title: "Confirmar enlace", robots: { index: false }, referrer: "no-referrer" };

export default function Confirmar({ searchParams }: PageProps<"/auth/confirmar">) {
  return (
    <Suspense fallback={<EsqueletoPagina />}><Contenido searchParams={searchParams} /></Suspense>
  );
}
async function Contenido({ searchParams }: Pick<PageProps<"/auth/confirmar">, "searchParams">) {
  const { token_hash, type } = await searchParams, correo = type === "signup";
  return (
    <MarcoAcceso titulo={correo ? "Confirma tu correo" : "Cambia tu contraseña"} texto={correo ? "Pulsa el botón para activar tu cuenta." : undefined}>
      {typeof token_hash === "string" ? (
        <Formulario accion={correo ? confirmarCorreo : confirmarEnlace} boton={correo ? "Activar mi cuenta" : "Continuar"} campos={[]} ocultos={{ token_hash }} />
      ) : (
        <Aviso tipo="error">El enlace no es válido.</Aviso>
      )}
      {correo
        ? <BotonEnlace href="/entrar" variante="borde" className="w-full">Ya la activé, entrar</BotonEnlace>
        : typeof token_hash !== "string" && <BotonEnlace href="/recuperar">Solicitar otro</BotonEnlace>}
    </MarcoAcceso>
  );
}
