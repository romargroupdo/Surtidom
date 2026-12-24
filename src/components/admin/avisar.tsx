"use client";

import { MessageCircle } from "lucide-react";
import { registrarAviso } from "@/acciones/panel/pedidos";
import { enlaceWhatsapp, mensajeAviso, PLANTILLAS, type DatosAviso, type Plantilla } from "@/lib/avisos";

export function BotonAviso({ pedido, plantilla, datos }: { pedido: string; plantilla: Plantilla; datos: DatosAviso }) {
  return (
    <a href={enlaceWhatsapp(datos.telefono, mensajeAviso(plantilla, datos))} target="_blank" rel="noopener noreferrer" onClick={() => void registrarAviso(pedido, plantilla)}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-campo px-5 text-[15px] font-semibold hover:bg-suave">
      <MessageCircle aria-hidden className="size-5" /> {PLANTILLAS[plantilla]}
    </a>
  );
}
