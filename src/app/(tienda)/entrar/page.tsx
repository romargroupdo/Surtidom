import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { entrar } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { BotonEnlace, EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";
import { rutaSegura } from "@/lib/rutas";

export const metadata: Metadata = { title: "Entrar" };

export default function Entrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <MarcoAcceso titulo="Entra a tu cuenta">
      <Suspense fallback={<EsqueletoPagina />}><Contenido searchParams={searchParams} /></Suspense>
    </MarcoAcceso>
  );
}
async function Contenido({ searchParams }: Pick<PageProps<"/entrar">, "searchParams">) {
  const volver = rutaSegura((await searchParams).volver);
  return (
    <>
      <Formulario
        accion={entrar}
        boton="Entrar"
        ocultos={{ volver }}
        campos={[
          { nombre: "correo", etiqueta: "Correo", tipo: "email", autoComplete: "email" },
          { nombre: "clave", etiqueta: "Contraseña", tipo: "password", autoComplete: "current-password" },
        ]}
      >
        <Link href="/recuperar" className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Olvidé mi contraseña</Link>
      </Formulario>
      <BotonEnlace href={`/crear-cuenta?volver=${encodeURIComponent(volver)}`} variante="borde" className="w-full">Crear cuenta</BotonEnlace>
    </>
  );
}
