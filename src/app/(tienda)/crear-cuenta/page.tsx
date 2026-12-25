import type { Metadata } from "next";
import { Suspense } from "react";
import { registrar, registrarEmpresa } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { TiposCuenta } from "@/components/tienda/tipos-cuenta";
import { BotonEnlace, EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario, type Campo } from "@/components/ui/formulario";
import { rutaSegura } from "@/lib/rutas";
import { TIPOS_NEGOCIO } from "@/lib/validacion";

export const metadata: Metadata = { title: "Crear cuenta" };

const TELEFONO: Campo = { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel-national", placeholder: "809-000-0000" };
const ACCESO: Campo[] = [
  { nombre: "correo", etiqueta: "Correo", tipo: "email", autoComplete: "email" },
  { nombre: "clave", etiqueta: "Contraseña", tipo: "password", autoComplete: "new-password", ayuda: "Al menos 8 caracteres." },
];
const PERSONAL: Campo[] = [{ nombre: "nombre", etiqueta: "Nombre completo", autoComplete: "name", maxLength: 120 }, TELEFONO, ...ACCESO];
const EMPRESA: Campo[] = [
  { nombre: "empresa", etiqueta: "Nombre de la empresa", autoComplete: "organization", maxLength: 160 },
  { nombre: "documento", etiqueta: "RNC o cédula", inputMode: "numeric" },
  { nombre: "tipo", etiqueta: "Tipo de negocio", opciones: TIPOS_NEGOCIO.map((t) => ({ valor: t, texto: t })) },
  { nombre: "direccion", etiqueta: "Dirección de la empresa", autoComplete: "street-address", maxLength: 300 },
  { nombre: "nombre", etiqueta: "Persona de contacto", autoComplete: "name", maxLength: 120 },
  TELEFONO,
  ...ACCESO,
];

export default function CrearCuenta({ searchParams }: PageProps<"/crear-cuenta">) {
  return (
    <MarcoAcceso titulo="Crea tu cuenta">
      <Suspense fallback={<EsqueletoPagina />}><Contenido searchParams={searchParams} /></Suspense>
    </MarcoAcceso>
  );
}
async function Contenido({ searchParams }: Pick<PageProps<"/crear-cuenta">, "searchParams">) {
  const s = await searchParams, volver = rutaSegura(s.volver), empresa = s.tipo === "empresa";
  return (
    <>
      <TiposCuenta volver={volver} actual={empresa ? "empresa" : "personal"} />
      {empresa && <p className="text-gris">Revisamos cada solicitud. Cuando la aprobemos verás los precios al por mayor; mientras tanto puedes comprar al detalle.</p>}
      <Formulario
        key={empresa ? "empresa" : "personal"}
        accion={empresa ? registrarEmpresa : registrar}
        boton={empresa ? "Crear cuenta de empresa" : "Crear cuenta"}
        ocultos={{ volver }}
        unaVez
        campos={empresa ? EMPRESA : PERSONAL}
      />
      <BotonEnlace href={`/entrar?volver=${encodeURIComponent(volver)}`} variante="borde" className="w-full">Ya tengo cuenta</BotonEnlace>
    </>
  );
}
