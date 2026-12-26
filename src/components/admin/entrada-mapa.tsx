"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, LocateFixed } from "lucide-react";
import type { Map as Mapa, Marker } from "leaflet";
import { Entrada } from "@/components/admin/campos";
import { Boton } from "@/components/ui/basicos";
import { CENTROS, leerUbicacion } from "@/lib/ubicacion";

const PIN = '<svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M12 23s8-7.6 8-13.5a8 8 0 1 0-16 0C4 15.4 12 23 12 23Z" fill="#ffd21f" stroke="#15130d" stroke-width="1.6"/><circle cx="12" cy="9.5" r="3" fill="#15130d"/></svg>';

/** Ubicación con pin: se toca el mapa o se arrastra. El campo de texto es lo que se envía y también sirve sin mapa. */
export function EntradaMapa({ name, etiqueta, inicial, provincia, invalido }: { invalido?: boolean; name: string; etiqueta: string; inicial: string; provincia?: string }) {
  const caja = useRef<HTMLDivElement>(null), marco = useRef<HTMLDivElement>(null);
  const mapa = useRef<Mapa>(null), pin = useRef<Marker>(null), pintar = useRef<(lat: number, lng: number, centrar?: boolean) => void>(null);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);
  const campo = () => marco.current!.querySelector("input")!;
  /** Escribe en el campo como si lo hiciera la persona, para que el formulario se entere. */
  const escribir = (lat: number, lng: number) => {
    const v = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    if (!leerUbicacion(v)) { setAviso("Ese lugar está fuera del país."); return false; }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo(), v);
    campo().dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  };
  const alMover = useRef(escribir);
  useEffect(() => { alMover.current = escribir; });

  useEffect(() => {
    let vivo = true;
    void import("leaflet").then(({ default: L }) => {
      if (!vivo || !caja.current) return;
      const puesto = leerUbicacion(campo().value), centro = provincia && CENTROS[provincia];
      const m = L.map(caja.current, { zoomControl: false, scrollWheelZoom: false, minZoom: 7, maxBounds: [[16.5, -73.5], [21, -67]] });
      m.setView(puesto ?? (centro || [18.8, -70.2]), puesto ? 17 : centro ? 13 : 8);
      m.attributionControl.setPrefix(false);
      L.control.zoom({ zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(m);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' })
        .on("tileerror", () => setAviso("El mapa no cargó completo. También puedes pegar la ubicación arriba.")).addTo(m);
      const icono = L.divIcon({ html: PIN, className: "", iconSize: [44, 44], iconAnchor: [22, 42] });
      pintar.current = (lat, lng, centrar) => {
        if (pin.current) pin.current.setLatLng([lat, lng]);
        else {
          const p = L.marker([lat, lng], { icon: icono, draggable: true, keyboard: false, title: "Arrastra para ajustar" }).addTo(m);
          let antes = p.getLatLng();
          p.on("dragstart", () => { antes = p.getLatLng(); });
          p.on("dragend", () => { const q = p.getLatLng(); if (!alMover.current(q.lat, q.lng)) p.setLatLng(antes); });
          pin.current = p;
        }
        if (centrar) m.setView([lat, lng], Math.max(m.getZoom(), 17));
      };
      m.on("click", (e) => alMover.current(e.latlng.lat, e.latlng.lng));
      // La rueda solo acerca cuando el mapa está en uso; si no, impediría bajar por la página.
      m.on("focus", () => m.scrollWheelZoom.enable());
      m.on("blur", () => m.scrollWheelZoom.disable());
      if (puesto) pintar.current(puesto.lat, puesto.lng);
      mapa.current = m;
    }).catch(() => { if (vivo) setAviso("El mapa no cargó. Pega la ubicación arriba."); });
    return () => { vivo = false; mapa.current?.remove(); mapa.current = null; pin.current = null; pintar.current = null; };
  }, [provincia]);

  const aqui = () => {
    if (!navigator.geolocation) return setAviso("Tu navegador no permite compartir la ubicación.");
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setBuscando(false);
      if (escribir(coords.latitude, coords.longitude)) mapa.current?.setView([coords.latitude, coords.longitude], 17);
    }, () => { setBuscando(false); setAviso("No pudimos leer tu ubicación. Toca el lugar en el mapa."); }, { enableHighAccuracy: true, timeout: 15_000 });
  };
  return (
    <div ref={marco} className="space-y-3">
      <Entrada aria-invalid={invalido} name={name} etiqueta={etiqueta} defaultValue={inicial} maxLength={2000} autoComplete="off" ayuda="Toca el mapa para poner el pin y arrástralo para ajustar. También puedes pegar los números o un enlace largo de Google Maps."
        onChange={(e) => {
          setAviso("");
          const p = leerUbicacion(e.target.value);
          if (p) pintar.current?.(p.lat, p.lng, e.target === document.activeElement);
          else { pin.current?.remove(); pin.current = null; }
        }} />
      <div ref={caja} role="group" aria-label={`Mapa: ${etiqueta}`} className="isolate h-72 w-full overflow-hidden rounded-2xl border border-campo bg-suave sm:h-80 [&_.leaflet-control-zoom_a]:!size-11 [&_.leaflet-control-zoom_a]:!leading-[44px]" />
      <Boton type="button" variante="borde" onClick={aqui} disabled={buscando}>{buscando ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <LocateFixed aria-hidden className="size-5" />} Estoy en el lugar</Boton>
      <p role="status" className="text-sm text-gris empty:hidden">{aviso}</p>
    </div>
  );
}
