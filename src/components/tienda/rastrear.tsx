"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { rastrear, type RespuestaRastreo } from "@/acciones/rastreo";
import { EnVivo } from "@/components/tienda/en-vivo";
import { Guia, LineaTiempo } from "@/components/tienda/linea-tiempo";
import { Aviso, Tarjeta } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { CampoForm } from "@/components/ui/formulario";
import { METODO_ENVIO, plazo } from "@/lib/formato";

export function Rastrear({ numero }: { numero: string }) {
  const [r, setR] = useState<RespuestaRastreo>({});
  const [datos, setDatos] = useState({ numero, digitos: "" });
  const [pendiente, iniciar] = useTransition();
  const buscar = (d: typeof datos, callado = false) => iniciar(async () => {
    try {
      const x = await rastrear(d);
      if (!callado || x.pedido) setR(x);
    } catch {
      if (!callado) setR({ mensaje: "No hubo conexión. Prueba otra vez." });
    }
  });
  const o = r.pedido;
  return (
    <div className="space-y-6">
      <form noValidate className="space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), d = { numero: String(f.get("numero")), digitos: String(f.get("digitos")) };
        setDatos(d);
        buscar(d);
      }}>
        <CampoForm campo={{ nombre: "numero", etiqueta: "Número de pedido", placeholder: "SD-1024", maxLength: 16, autoComplete: "off" }} valor={datos.numero} />
        <CampoForm campo={{ nombre: "digitos", etiqueta: "Últimos 4 dígitos de tu teléfono", inputMode: "numeric", maxLength: 4, autoComplete: "off" }} valor={datos.digitos} />
        {r.mensaje && <Aviso tipo="error">{r.mensaje}</Aviso>}
        <BotonEnviar disabled={pendiente} className="w-full">{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}Rastrear pedido</BotonEnviar>
      </form>
      {o && (
        <Tarjeta className="space-y-5">
          <EnVivo pedidoId={o.id} alCambiar={() => buscar(datos, true)} />
          <div><h2 className="text-xl font-bold">Pedido {o.numero}</h2><p className="text-[15px] text-gris">{METODO_ENVIO[o.metodo]}{o.min !== null && o.max !== null && `. ${plazo(o.min, o.max)}`}</p></div>
          <Guia {...o.guia} />
          <LineaTiempo historial={o.historial} />
        </Tarjeta>
      )}
    </div>
  );
}
