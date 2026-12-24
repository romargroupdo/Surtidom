import type { Metadata } from "next";
import { Suspense } from "react";
import { cambiarClave } from "@/acciones/acceso";
import { MarcoCuenta } from "@/components/tienda/marco-cuenta";
import { EsqueletoPagina } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";
import { exigirUsuario } from "@/lib/auth";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default function Clave() {
  return <MarcoCuenta titulo="Cambiar contraseña"><Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense></MarcoCuenta>;
}
async function Contenido() {
  await exigirUsuario("/cuenta/clave");
  return (
    <Formulario
      accion={cambiarClave}
      boton="Guardar contraseña"
      campos={[
        { nombre: "clave", etiqueta: "Contraseña nueva", tipo: "password", autoComplete: "new-password", ayuda: "Al menos 8 caracteres." },
        { nombre: "repetir", etiqueta: "Repite la contraseña", tipo: "password", autoComplete: "new-password" },
      ]}
    />
  );
}
