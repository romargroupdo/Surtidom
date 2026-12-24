"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Boton, EstadoVacio } from "@/components/ui/basicos";

export default function ErrorPagina({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main id="contenido" className="mx-auto w-full max-w-xl px-4 py-16">
      <EstadoVacio icono={TriangleAlert} titulo="Algo salió mal" accion={<Boton onClick={() => retry()}>Intentar de nuevo</Boton>}>
        No pudimos cargar esta parte. Tus datos están guardados.
      </EstadoVacio>
    </main>
  );
}
