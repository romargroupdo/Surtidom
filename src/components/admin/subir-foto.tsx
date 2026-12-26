"use client";

import { useRef, useState, useTransition } from "react";
import { LoaderCircle, Upload } from "lucide-react";
import { CampoFotos, useFotos } from "@/components/admin/campo-fotos";
import { Entrada, Selector } from "@/components/admin/campos";
import { Aviso } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";

export const claseArchivo = "block w-full min-w-0 rounded-2xl border border-campo p-2 text-base file:mr-3 file:min-h-10 file:rounded-full file:border-0 file:bg-suave file:px-4 file:font-semibold";
export function SubirFoto({ producto, nombre, variantes }: { producto: string; nombre: string; variantes: { id: string; nombre: string }[] }) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const fotos = useFotos();
  const subir = () => iniciar(async () => {
    const f = new FormData(form.current!);
    const problema = await fotos.subir(producto, String(f.get("alt") || nombre), String(f.get("variante") ?? ""));
    setEstado(problema ? { mensaje: problema } : { ok: true, mensaje: "Fotos guardadas." });
    if (!problema) form.current?.reset();
  });
  return (
    <form ref={form} className="space-y-4" onSubmit={(e) => { e.preventDefault(); subir(); }}>
      <CampoFotos fotos={fotos} etiqueta="Agregar fotos" />
      {fotos.listas > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Entrada name="alt" etiqueta="Descripción de la foto (opcional)" maxLength={160} />
          <Selector name="variante" etiqueta="Es de la variante"><option value="">Todas</option>{variantes.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}</Selector>
        </div>
      )}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      {fotos.listas > 0 && <BotonEnviar variante="borde" disabled={pendiente || fotos.ocupada}>{pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Upload aria-hidden className="size-5" />} {fotos.listas > 1 ? "Subir fotos" : "Subir foto"}</BotonEnviar>}
    </form>
  );
}
