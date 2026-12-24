import type { Metadata } from "next";
import { Suspense } from "react";
import { guardarPerfil } from "@/acciones/cuenta";
import { MarcoCuenta } from "@/components/tienda/marco-cuenta";
import { EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";
import { exigirUsuario } from "@/lib/auth";
import { telefono } from "@/lib/formato";

export const metadata: Metadata = { title: "Datos personales" };

export default function Perfil() {
  return <MarcoCuenta titulo="Datos personales"><Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense></MarcoCuenta>;
}
async function Contenido() {
  const u = await exigirUsuario("/cuenta/perfil");
  return (
    <Formulario
      accion={guardarPerfil}
      boton="Guardar"
      campos={[
        { nombre: "nombre", etiqueta: "Nombre completo", autoComplete: "name", valor: u.nombre, maxLength: 120 },
        { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel-national", valor: telefono(u.telefono) },
      ]}
    />
  );
}
