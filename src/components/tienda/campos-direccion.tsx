"use client";

import { useEffect, useId, useState } from "react";
import { LocateFixed, LoaderCircle, MapPin } from "lucide-react";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { EntradaMapa } from "@/components/admin/entrada-mapa";
import { Boton, cx } from "@/components/ui/basicos";
import { CampoForm } from "@/components/ui/formulario";
import type { Cobertura } from "@/lib/catalogo";

export type ValoresDireccion = Partial<Record<"municipio" | "sector" | "calle" | "numero" | "referencia" | "latitud" | "longitud" | "documento" | "codigoPostal", string>>;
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
export function CamposDireccion({ cobertura, inicial = {}, errores = {}, juyendo = false }: { cobertura: Cobertura; /** Pide además lo que exige Juyendo: cédula y punto en el mapa. */ juyendo?: boolean; inicial?: ValoresDireccion; errores?: Record<string, string> }) {
  const id = useId();
  const [municipio, setMunicipio] = useState(inicial.municipio ?? "");
  const [provincia, setProvincia] = useState(() => cobertura.find((p) => p.municipios.some((m) => m.codigo === inicial.municipio))?.codigo ?? "");
  const municipios = cobertura.find((p) => p.codigo === provincia)?.municipios ?? [];
  const sectores = municipios.find((m) => m.codigo === municipio)?.sectores ?? [];
  const oficiales = useSectores(municipio);
  const nombres = [...new Set([...sectores, ...oficiales])];
  const nombreProvincia = cobertura.find((p) => p.codigo === provincia)?.nombre;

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
      <div>
        {/* La clave lo vacía al cambiar de municipio: un sector no pasa de uno a otro. */}
        <EntradaLista key={municipio} name="sector" etiqueta="Sector" opciones={nombres.map((valor) => ({ valor }))} defaultValue={municipio === (inicial.municipio ?? "") ? inicial.sector ?? "" : ""} maxLength={80} disabled={!municipio}
          placeholder={municipio ? "Elige o escribe tu sector" : "Primero el municipio"} aria-invalid={Boolean(errores.sector)}
          ayuda={sectores.length ? `Sectores con tarifa propia: ${sectores.join(", ")}.` : "Escribe para buscarlo. Si no aparece, déjalo escrito."} />
        {errores.sector && <p className="mt-1.5 text-sm font-medium text-error">{errores.sector}</p>}
      </div>
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <CampoForm campo={{ nombre: "calle", etiqueta: "Calle", autoComplete: "address-line1", maxLength: 120 }} error={errores.calle} valor={inicial.calle ?? ""} />
        <CampoForm campo={{ nombre: "numero", etiqueta: "Número o apartamento", maxLength: 40 }} error={errores.numero} valor={inicial.numero ?? ""} />
      </div>
      <CampoForm campo={{ nombre: "referencia", etiqueta: juyendo ? "Indicaciones para el mensajero" : "Referencia", maxLength: juyendo ? 255 : 300, ayuda: "Por ejemplo: frente al parque, portón negro." }} error={errores.referencia} valor={inicial.referencia ?? ""} />
      {juyendo ? (
        <>
          <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
            <CampoForm campo={{ nombre: "documento", etiqueta: "Cédula o pasaporte de quien recibe", autoComplete: "off", maxLength: 25, ayuda: "Juyendo la exige para entregar. Solo la ve el administrador." }} error={errores.documento} valor={inicial.documento ?? ""} />
            <CampoForm campo={{ nombre: "codigoPostal", etiqueta: "Código postal (opcional)", inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 }} error={errores.codigoPostal} valor={inicial.codigoPostal ?? ""} />
          </div>
          <div>
            <EntradaMapa name="ubicacion" etiqueta="Punto de entrega en el mapa" inicial={inicial.latitud && inicial.longitud ? `${inicial.latitud}, ${inicial.longitud}` : ""} provincia={nombreProvincia} invalido={Boolean(errores.latitud)} />
            {errores.latitud && <p className="mt-1.5 text-sm font-medium text-error">{errores.latitud}</p>}
          </div>
        </>
      ) : <Ubicacion inicial={inicial.latitud && inicial.longitud ? { lat: inicial.latitud, lng: inicial.longitud } : null} error={errores.latitud} />}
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
