"use client";

import { useId, useState } from "react";
import { MapPin, MessageCircle, Truck } from "lucide-react";
import type { Cobertura } from "@/lib/catalogo";
import { dineroCorto, plazo } from "@/lib/formato";

export function EntregaEstimada({ cobertura, whatsapp, inicial = "", alElegir }: { cobertura: Cobertura; whatsapp: string | null; inicial?: string; alElegir?: (codigo: string) => void }) {
  const id = useId();
  const [codigo, setCodigo] = useState(inicial);
  const m = cobertura.flatMap((p) => p.municipios).find((x) => x.codigo === codigo);
  return (
    <section className="rounded-tarjeta border border-borde p-5">
      <label htmlFor={id} className="flex items-center gap-2 font-semibold"><MapPin aria-hidden className="size-5" /> ¿Dónde lo recibes?</label>
      <select id={id} value={codigo} onChange={(e) => { setCodigo(e.target.value); alElegir?.(e.target.value); }} className="mt-3 h-12 w-full rounded-2xl border border-campo bg-white px-4 text-base">
        <option value="">Elige tu municipio</option>
        {cobertura.map((p) => (
          <optgroup key={p.nombre} label={p.nombre}>
            {p.municipios.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}</option>)}
          </optgroup>
        ))}
      </select>
      <div role="status" className="text-[15px]">
        {m?.zona && (
          <div className="mt-4 flex gap-3">
            <Truck aria-hidden className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">{plazo(m.zona.min, m.zona.max)}</p>
              <p className="text-gris">
                {m.zona.costo === null ? "Envío con Juyendo. El costo se calcula en el pago, según lo que compres." : `Envío: ${dineroCorto(m.zona.costo)}.`}{m.zona.gratisDesde !== null && ` Gratis desde ${dineroCorto(m.zona.gratisDesde)}.`}
              </p>
              {m.zona.alRecibir && <p className="text-gris">Puedes pagar al recibir.</p>}
              {m.porSector && <p className="text-gris">El costo puede cambiar según tu sector.</p>}
            </div>
          </div>
        )}
        {m && !m.zona && (
          <div className="mt-4">
            <p className="font-semibold">{m.porSector ? "Entregamos solo en algunos sectores de este municipio." : "Todavía no entregamos en este municipio."}</p>
            {whatsapp && (
              <a href={`https://wa.me/1${whatsapp}?text=${encodeURIComponent(`Hola, ¿pueden entregar en ${m.nombre}?`)}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
                <MessageCircle aria-hidden className="size-5" /> Consultar por WhatsApp
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
