"use client";

import { useEffect, useId, useRef, useState } from "react";
import { EntradaLista, llano } from "@/components/admin/entrada-lista";
import { EntradaMapa } from "@/components/admin/entrada-mapa";
import { rellenar } from "@/components/mapa/rellenar";
import { cx } from "@/components/ui/basicos";
import { CampoForm } from "@/components/ui/formulario";
import type { Lugar } from "@/lib/buscar-lugar";
import type { Cobertura } from "@/lib/catalogo";

export type ValoresDireccion = Partial<Record<"municipio" | "sector" | "calle" | "numero" | "referencia" | "latitud" | "longitud" | "ubicacion" | "documento" | "codigoPostal", string>>;
/** Sectores oficiales de cada municipio (ONE). Si la lista no carga, el sector se escribe. */
function useSectores(municipio: string) {
  const [lista, setLista] = useState<{ de: string; nombres: string[] }>({ de: "", nombres: [] });
  useEffect(() => {
    if (!municipio) return;
    let vigente = true;
    fetch(`/sectores/${municipio}.json`).then((r) => (r.ok ? r.json() : [])).then((nombres: string[]) => { if (vigente) setLista({ de: municipio, nombres }); }, () => {});
    return () => { vigente = false; };
  }, [municipio]);
  return lista.de === municipio ? lista.nombres : [];
}
const claseSelect = (error: boolean) => cx("h-12 w-full rounded-2xl border bg-white px-4 text-base disabled:bg-suave disabled:text-gris", error ? "border-error" : "border-campo");

/** Campos de una dirección dominicana. Se leen con FormData del formulario que los contiene. */
export function CamposDireccion({ cobertura, inicial = {}, errores = {}, juyendo = false }: { cobertura: Cobertura; /** Pide además la cédula, que exige Juyendo. */ juyendo?: boolean; inicial?: ValoresDireccion; errores?: Record<string, string> }) {
  const id = useId();
  const marco = useRef<HTMLDivElement>(null);
  const sectorPuesto = useRef("");
  const [sector, setSector] = useState(inicial.sector ?? "");
  const [municipio, setMunicipio] = useState(inicial.municipio ?? "");
  const [provincia, setProvincia] = useState(() => cobertura.find((p) => p.municipios.some((m) => m.codigo === inicial.municipio))?.codigo ?? "");
  const municipios = cobertura.find((p) => p.codigo === provincia)?.municipios ?? [];
  const sectores = municipios.find((m) => m.codigo === municipio)?.sectores ?? [];
  const oficiales = useSectores(municipio);
  const nombres = [...new Set([...sectores, ...oficiales])];
  const nombreProvincia = cobertura.find((p) => p.codigo === provincia)?.nombre;

  /** La calle es siempre la del pin. El número y el sector solo se tocan si no los escribió la persona. */
  const hallado = (l: Lugar) => {
    rellenar(marco.current, "calle", l.calle, true);
    rellenar(marco.current, "numero", l.numero);
    const previo = sectorPuesto.current;
    // "Zona 3" y parecidos son divisiones del mapa, no sectores que la gente use.
    const barrio = l.barrio && !/^zona\b/i.test(l.barrio) ? l.barrio.slice(0, 80) : "";
    const nuevo = nombres.find((n) => llano(n) === llano(barrio)) ?? barrio;
    sectorPuesto.current = nuevo;
    setSector((s) => (s && s !== previo ? s : nuevo));
  };

  return (
    <div ref={marco} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-p`} className="mb-1.5 block text-[15px] font-medium">Provincia</label>
          <select id={`${id}-p`} value={provincia} autoComplete="address-level1" onChange={(e) => { setProvincia(e.target.value); setMunicipio(""); setSector(""); }} className={claseSelect(Boolean(errores.municipio) && !provincia)}>
            <option value="">Elige la provincia</option>
            {cobertura.map((p) => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-m`} className="mb-1.5 block text-[15px] font-medium">Municipio</label>
          <select id={`${id}-m`} name="municipio" value={municipio} disabled={!provincia} onChange={(e) => { setMunicipio(e.target.value); setSector(""); }} aria-invalid={Boolean(errores.municipio)} aria-describedby={errores.municipio && `${id}-e`} className={claseSelect(Boolean(errores.municipio))}>
            <option value="">{provincia ? "Elige el municipio" : "Primero la provincia"}</option>
            {municipios.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
          </select>
          {errores.municipio && <p id={`${id}-e`} className="mt-1.5 text-sm font-medium text-error">{errores.municipio}</p>}
        </div>
      </div>
      <div>
        {/* La clave lo vacía al cambiar de municipio: un sector no pasa de uno a otro. */}
        <EntradaLista key={municipio} name="sector" etiqueta="Sector" opciones={nombres.map((valor) => ({ valor }))} value={sector} maxLength={80} disabled={!municipio} onChange={(e) => setSector(e.target.value)}
          placeholder={municipio ? "Elige o escribe tu sector" : "Primero el municipio"} aria-invalid={Boolean(errores.sector)}
          ayuda={sectores.length ? `Sectores con tarifa propia: ${sectores.join(", ")}.` : "Escribe para buscarlo. Si no aparece, déjalo escrito."} />
        {errores.sector && <p className="mt-1.5 text-sm font-medium text-error">{errores.sector}</p>}
      </div>
      <div>
        <EntradaMapa name="ubicacion" etiqueta="Punto de entrega en el mapa" provincia={nombreProvincia} municipio={municipios.find((m) => m.codigo === municipio)?.nombre} sector={sector} error={errores.latitud}
          inicial={inicial.ubicacion ?? (inicial.latitud && inicial.longitud ? `${inicial.latitud}, ${inicial.longitud}` : "")}
          alHallar={hallado} />
      </div>
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <CampoForm campo={{ nombre: "calle", etiqueta: "Calle", autoComplete: "address-line1", maxLength: 120 }} error={errores.calle} valor={inicial.calle ?? ""} />
        <CampoForm campo={{ nombre: "numero", etiqueta: "Número o apartamento", maxLength: 40 }} error={errores.numero} valor={inicial.numero ?? ""} />
      </div>
      <CampoForm campo={{ nombre: "referencia", etiqueta: juyendo ? "Indicaciones para el mensajero" : "Referencia", maxLength: juyendo ? 255 : 300, ayuda: "Por ejemplo: frente al parque, portón negro." }} error={errores.referencia} valor={inicial.referencia ?? ""} />
      {juyendo && (
        <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
          <CampoForm campo={{ nombre: "documento", etiqueta: "Cédula o pasaporte de quien recibe", autoComplete: "off", maxLength: 25, ayuda: "Juyendo la exige para entregar. Solo la ve el administrador." }} error={errores.documento} valor={inicial.documento ?? ""} />
          <CampoForm campo={{ nombre: "codigoPostal", etiqueta: "Código postal (opcional)", inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 }} error={errores.codigoPostal} valor={inicial.codigoPostal ?? ""} />
        </div>
      )}
    </div>
  );
}
