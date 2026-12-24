"use client";

import { useEffect } from "react";
import "./globals.css";
import { Boton } from "@/components/ui/basicos";

/** Último recurso: solo aparece si falla la página completa. */
export default function ErrorGeneral({ error }: { error: unknown }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="es-DO">
      <body>
        <title>Algo salió mal | surtidom</title>
        <main className="mx-auto max-w-md space-y-4 px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">Algo salió mal</h1>
          <p className="text-gris">No pudimos abrir la tienda. Tus datos están guardados.</p>
          <Boton onClick={() => location.reload()}>Intentar de nuevo</Boton>
        </main>
      </body>
    </html>
  );
}
