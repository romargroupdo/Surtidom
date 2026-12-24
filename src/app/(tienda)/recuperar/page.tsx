import type { Metadata } from "next";
import { recuperar } from "@/acciones/acceso";
import { MarcoAcceso } from "@/components/tienda/marco-acceso";
import { BotonEnlace } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function Recuperar() {
  return (
    <MarcoAcceso titulo="Recupera tu contraseña" texto="Te enviaremos un enlace a tu correo.">
      <Formulario accion={recuperar} boton="Enviar enlace" campos={[{ nombre: "correo", etiqueta: "Correo", tipo: "email", autoComplete: "email" }]} />
      <BotonEnlace href="/entrar" variante="borde" className="w-full">Volver a entrar</BotonEnlace>
    </MarcoAcceso>
  );
}
