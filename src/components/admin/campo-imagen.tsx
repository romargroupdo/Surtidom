"use client";

import { useState, useTransition } from "react";
import { prepararBanner } from "@/acciones/panel/ajustes";
import { claseArchivo } from "@/components/admin/subir-foto";
import { subirImagen } from "@/lib/subir";

/** Sube al elegir y deja la ruta en un campo oculto del formulario. */
export function CampoImagen() {
  const [ruta, setRuta] = useState("");
  const [aviso, setAviso] = useState("");
  const [pendiente, iniciar] = useTransition();
  return (
    <div>
      <input type="hidden" name="imagen" value={ruta} />
      <label className="block"><span className="mb-1.5 block text-[15px] font-medium">Imagen (opcional)</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pendiente} className={claseArchivo} onChange={(e) => {
          const archivo = e.target.files?.[0];
          setRuta(""); setAviso("");
          if (archivo) iniciar(async () => {
            const r = await subirImagen(archivo, prepararBanner);
            if ("mensaje" in r) setAviso(r.mensaje); else { setRuta(r.ruta); setAviso("Imagen lista. Guarda el banner para usarla."); }
          });
        }} />
      </label>
      <p role="status" className="mt-1.5 text-sm text-gris">{pendiente ? "Subiendo imagen" : aviso || "Se ve a la derecha del texto. Mejor cuadrada, con el producto sobre el color del banner."}</p>
    </div>
  );
}
