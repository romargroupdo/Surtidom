import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { BotonEnlace, EstadoVacio } from "@/components/ui/basicos";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NoEncontrado() {
  return (
    <main id="contenido" className="mx-auto w-full max-w-xl px-4 py-16">
      <EstadoVacio icono={SearchX} titulo="No encontramos esta página" accion={<BotonEnlace href="/">Ir al inicio</BotonEnlace>}>
        Puede que el enlace haya cambiado o que no tengas acceso.
      </EstadoVacio>
    </main>
  );
}
