"use client";

import { useRef, useState, useTransition } from "react";
import { LoaderCircle, Upload } from "lucide-react";
import { guardarFoto, prepararFoto } from "@/acciones/panel/productos";
import { Entrada, Selector } from "@/components/admin/campos";
import { Aviso } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { subirImagen } from "@/lib/subir";

export const claseArchivo = "block w-full min-w-0 rounded-2xl border border-campo p-2 text-base file:mr-3 file:min-h-10 file:rounded-full file:border-0 file:bg-suave file:px-4 file:font-semibold";
export function SubirFoto({ producto, nombre, variantes }: { producto: string; nombre: string; variantes: { id: string; nombre: string }[] }) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const subir = () => iniciar(async () => {
    const f = new FormData(form.current!), archivo = f.get("foto") as File;
    if (!archivo?.size) return setEstado({ mensaje: "Elige una foto." });
    const r = await subirImagen(archivo, () => prepararFoto(producto));
    if ("mensaje" in r) return setEstado(r);
    const g = await guardarFoto(producto, r.ruta, String(f.get("alt") || nombre), String(f.get("variante") ?? "")).catch(() => ({ mensaje: "No hubo conexión. Prueba otra vez." }));
    setEstado(g);
    if ("ok" in g && g.ok) form.current?.reset();
  });
  return (
    <form ref={form} className="space-y-4" onSubmit={(e) => { e.preventDefault(); subir(); }}>
      <label className="block"><span className="mb-1.5 block text-[15px] font-medium">Nueva foto</span><input name="foto" type="file" accept="image/jpeg,image/png,image/webp" className={claseArchivo} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Entrada name="alt" etiqueta="Descripción de la foto (opcional)" maxLength={160} />
        <Selector name="variante" etiqueta="Es de la variante"><option value="">Todas</option>{variantes.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}</Selector>
      </div>
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <BotonEnviar variante="borde" disabled={pendiente}>{pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Upload aria-hidden className="size-5" />} Subir foto</BotonEnviar>
    </form>
  );
}
