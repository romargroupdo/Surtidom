"use client";

import { useState, useTransition } from "react";
import { Camera, LoaderCircle } from "lucide-react";
import { entregar, prepararFotoEntrega } from "@/acciones/reparto";
import { Casilla, Entrada } from "@/components/admin/campos";
import { claseArchivo } from "@/components/admin/subir-foto";
import { Aviso } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { subirImagen } from "@/lib/subir";

export function Entregar({ pedido, cobrar }: { pedido: string; cobrar: string | null }) {
  const [mensaje, setMensaje] = useState<string>();
  const [pendiente, iniciar] = useTransition();
  return (
    <form noValidate className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), foto = f.get("foto") as File, recibe = String(f.get("recibe")).trim();
      if (recibe.length < 2) return setMensaje("Escribe quién recibió el pedido.");
      if (!foto?.size) return setMensaje("Toma la foto de la entrega.");
      if (cobrar && f.get("cobrado") !== "on") return setMensaje(`Confirma que cobraste ${cobrar}.`);
      setMensaje(undefined);
      iniciar(async () => {
        const r = await subirImagen(foto, () => prepararFotoEntrega(pedido));
        if ("mensaje" in r) return setMensaje(r.mensaje);
        const fin = await entregar(pedido, recibe, r.ruta).catch(() => ({ mensaje: "No hubo conexión. Prueba otra vez.", ok: false }));
        if (!fin.ok) setMensaje(fin.mensaje);
      });
    }}>
      <Entrada name="recibe" etiqueta="Quién recibe" maxLength={120} autoComplete="off" />
      <label className="block"><span className="mb-1.5 block text-[15px] font-medium">Foto de la entrega</span><input name="foto" type="file" accept="image/*" capture="environment" className={claseArchivo} /></label>
      {cobrar && <Casilla name="cobrado" etiqueta={<>Ya cobré <strong>{cobrar}</strong></>} />}
      {mensaje && <Aviso tipo="error">{mensaje}</Aviso>}
      <BotonEnviar disabled={pendiente} className="w-full">{pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Camera aria-hidden className="size-5" />}{pendiente ? "Guardando entrega" : "Marcar entregado"}</BotonEnviar>
    </form>
  );
}
