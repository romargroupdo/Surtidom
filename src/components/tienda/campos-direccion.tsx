"use client";

import { useId, useState } from "react";
import { LocateFixed, LoaderCircle, MapPin } from "lucide-react";
import { Boton, cx } from "@/components/ui/basicos";
import { CampoForm } from "@/components/ui/formulario";
import type { Cobertura } from "@/lib/catalogo";

export type ValoresDireccion = Partial<Record<"municipio" | "sector" | "calle" | "numero" | "referencia" | "latitud" | "longitud", string>>;
const claseSelect = (error: boolean) => cx("h-12 w-full rounded-2xl border bg-white px-4 text-base disabled:bg-suave disabled:text-gris", error ? "border-error" : "border-campo");

/** Campos de una dirección dominicana. Se leen con FormData del formulario que los contiene. */
export function CamposDireccion({ cobertura, inicial = {}, errores = {} }: { cobertura: Cobertura; inicial?: ValoresDireccion; errores?: Record<string, string> }) {
  const id = useId();
  const [municipio, setMunicipio] = useState(inicial.municipio ?? "");
  const [provincia, setProvincia] = useState(() => cobertura.find((p) => p.municipios.some((m) => m.codigo === inicial.municipio))?.codigo ?? "");
  const municipios = cobertura.find((p) => p.codigo === provincia)?.municipios ?? [];
  const sectores = municipios.find((m) => m.codigo === municipio)?.sectores ?? [];

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-p`} className="mb-1.5 block text-[15px] font-medium">Provincia</label>
          <select id={`${id}-p`} value={provincia} autoComplete="address-level1" onChange={(e) => { setProvincia(e.target.value); setMunicipio(""); }} className={claseSelect(Boolean(errores.municipio) && !provincia)}>
            <option value="">Elige la provincia</option>
            {cobertura.map((p) => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-m`} className="mb-1.5 block text-[15px] font-medium">Municipio</label>
          <select id={`${id}-m`} name="municipio" value={municipio} disabled={!provincia} onChange={(e) => setMunicipio(e.target.value)} aria-invalid={Boolean(errores.municipio)} aria-describedby={errores.municipio && `${id}-e`} className={claseSelect(Boolean(errores.municipio))}>
            <option value="">{provincia ? "Elige el municipio" : "Primero la provincia"}</option>
            {municipios.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
          </select>
          {errores.municipio && <p id={`${id}-e`} className="mt-1.5 text-sm font-medium text-error">{errores.municipio}</p>}
        </div>
      </div>
      <CampoForm campo={{ nombre: "sector", etiqueta: "Sector", maxLength: 80, ayuda: sectores.length ? `Sectores con tarifa propia: ${sectores.join(", ")}.` : undefined }} error={errores.sector} valor={inicial.sector ?? ""} />
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <CampoForm campo={{ nombre: "calle", etiqueta: "Calle", autoComplete: "address-line1", maxLength: 120 }} error={errores.calle} valor={inicial.calle ?? ""} />
        <CampoForm campo={{ nombre: "numero", etiqueta: "Número o apartamento", maxLength: 40 }} error={errores.numero} valor={inicial.numero ?? ""} />
      </div>
      <CampoForm campo={{ nombre: "referencia", etiqueta: "Referencia", maxLength: 300, ayuda: "Por ejemplo: frente al parque, portón negro." }} error={errores.referencia} valor={inicial.referencia ?? ""} />
      <Ubicacion inicial={inicial.latitud && inicial.longitud ? { lat: inicial.latitud, lng: inicial.longitud } : null} error={errores.latitud} />
    </>
  );
}

function Ubicacion({ inicial, error }: { inicial: { lat: string; lng: string } | null; error?: string }) {
  const [punto, setPunto] = useState(inicial);
  const [estado, setEstado] = useState<"" | "buscando" | string>("");
  const buscar = () => {
    if (!navigator.geolocation) return setEstado("Tu navegador no permite compartir la ubicación.");
    setEstado("buscando");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const dentro = coords.latitude >= 17 && coords.latitude <= 20.5 && coords.longitude >= -72.5 && coords.longitude <= -68;
        if (dentro) setPunto({ lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) });
        setEstado(dentro ? "" : "Tu ubicación parece estar fuera del país. Puedes seguir sin ella.");
      },
      () => setEstado("No pudimos leer tu ubicación. Puedes seguir sin ella."),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  return (
    <div>
      <input type="hidden" name="latitud" value={punto?.lat ?? ""} />
      <input type="hidden" name="longitud" value={punto?.lng ?? ""} />
      {punto ? (
        <div className="flex flex-wrap items-center gap-x-4 text-[15px]">
          <span className="inline-flex items-center gap-2 font-medium text-exito"><MapPin aria-hidden className="size-5" /> Ubicación agregada</span>
          <a href={`https://www.google.com/maps?q=${punto.lat},${punto.lng}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">Ver en el mapa</a>
          <button type="button" onClick={() => setPunto(null)} className="min-h-11 underline underline-offset-4">Quitar</button>
        </div>
      ) : (
        <Boton type="button" variante="borde" onClick={buscar} disabled={estado === "buscando"} className="w-full sm:w-auto">
          {estado === "buscando" ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <LocateFixed aria-hidden className="size-5" />} Usar mi ubicación (opcional)
        </Boton>
      )}
      <p role="status" className="mt-1.5 text-sm text-gris">{error ?? (estado === "buscando" ? "Buscando tu ubicación" : estado || (!punto && "Úsala solo si estás ahora en el lugar de entrega."))}</p>
    </div>
  );
}
