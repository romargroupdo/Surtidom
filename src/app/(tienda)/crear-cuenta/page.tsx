import type { Metadata } from "next";
import { Suspense } from "react";
import { registrar } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { BotonEnlace, EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";
import { rutaSegura } from "@/lib/rutas";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function CrearCuenta({ searchParams }: PageProps<"/crear-cuenta">) {
  return (
    <MarcoAcceso titulo="Crea tu cuenta" texto="Si compras para un negocio, solicita los precios al por mayor después de registrarte.">
      <Suspense fallback={<EsqueletoPagina />}><Contenido searchParams={searchParams} /></Suspense>
    </MarcoAcceso>
  );
}
async function Contenido({ searchParams }: Pick<PageProps<"/crear-cuenta">, "searchParams">) {
  const volver = rutaSegura((await searchParams).volver);
  return (
    <>
      <Formulario
        accion={registrar}
        boton="Crear cuenta"
        ocultos={{ volver }}
        campos={[
          { nombre: "nombre", etiqueta: "Nombre completo", autoComplete: "name", maxLength: 120 },
          { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel-national", placeholder: "809-000-0000" },
          { nombre: "correo", etiqueta: "Correo", tipo: "email", autoComplete: "email" },
          { nombre: "clave", etiqueta: "Contraseña", tipo: "password", autoComplete: "new-password", ayuda: "Al menos 8 caracteres." },
        ]}
      />
      <BotonEnlace href={`/entrar?volver=${encodeURIComponent(volver)}`} variante="borde" className="w-full">Ya tengo cuenta</BotonEnlace>
    </>
  );
}
