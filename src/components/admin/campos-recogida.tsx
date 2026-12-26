"use client";

import { useRef, useState } from "react";
import { Entrada } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { EntradaMapa } from "@/components/admin/entrada-mapa";
import { rellenar } from "@/components/mapa/rellenar";

type Punto = { nombre: string; telefono: string; documento: string; ubicacion: string; direccion: string; indicaciones: string };
export type Persona = { valor: string; detalle?: string; telefono: string };
/** Punto de recogida: se elige un administrador, que trae su teléfono, o se escribe otra persona. */
export function CamposRecogida({ punto, personas, provincia }: { punto: Punto; personas: Persona[]; provincia?: string }) {
  const [telefono, setTelefono] = useState(punto.telefono);
  const [documento, setDocumento] = useState(punto.documento);
  const marco = useRef<HTMLDivElement>(null);
  return (
    <div ref={marco} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <EntradaLista<Persona> name="nombre" etiqueta="Quién entrega el paquete" ayuda="Elige un administrador o escribe otro nombre." maxLength={120} defaultValue={punto.nombre} opciones={personas}
          alElegir={(p) => { setTelefono(p.telefono); setDocumento(p.valor === punto.nombre ? punto.documento : ""); }} />
        <Entrada name="telefono" etiqueta="Teléfono" type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <Entrada name="documento" etiqueta="Su cédula o pasaporte" maxLength={25} autoComplete="off" value={documento} onChange={(e) => setDocumento(e.target.value)} />
      </div>
      <EntradaMapa name="ubicacion" etiqueta="Ubicación" inicial={punto.ubicacion} provincia={provincia} alHallar={(h) => rellenar(marco.current, "direccion", h.valor, true)} />
      <Entrada name="direccion" etiqueta="Dirección" maxLength={255} defaultValue={punto.direccion} ayuda="Calle, número y sector." />
      <Entrada name="indicaciones" etiqueta="Indicaciones para el mensajero (opcional)" maxLength={255} defaultValue={punto.indicaciones} />
    </div>
  );
}
