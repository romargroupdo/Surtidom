import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { PAIS, PIN, type Motor, type Opciones } from "@/components/mapa/motor";

/** Mapa de respaldo, de imágenes: se usa si el moderno no carga o el equipo no puede dibujarlo. */
export function mapaRespaldo(caja: HTMLElement, { inicial, centro, alMarcar, alFallar }: Opciones): Motor {
  let pin: L.Marker | null = null;
  const m = L.map(caja, { zoomControl: false, scrollWheelZoom: false, minZoom: 7, maxBounds: [[16.5, -73.5], [21, -67]] });
  m.setView(inicial ?? centro ?? PAIS, inicial ? 17 : centro ? 13 : 8);
  m.attributionControl.setPrefix(false);
  L.control.zoom({ zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(m);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' })
    .on("tileerror", () => alFallar("El mapa no cargó completo. También puedes pegar la ubicación arriba.")).addTo(m);
  const icono = L.divIcon({ html: PIN, className: "", iconSize: [44, 44], iconAnchor: [22, 42] });
  const poner: Motor["poner"] = (p, centrar) => {
    if (pin) pin.setLatLng(p);
    else {
      const nuevo = pin = L.marker(p, { icon: icono, draggable: true, keyboard: false, title: "Arrastra para ajustar" }).addTo(m);
      let antes = nuevo.getLatLng();
      nuevo.on("dragstart", () => { antes = nuevo.getLatLng(); });
      nuevo.on("dragend", () => { const { lat, lng } = nuevo.getLatLng(); if (!alMarcar({ lat, lng })) nuevo.setLatLng(antes); });
    }
    if (centrar) m.setView(p, Math.max(m.getZoom(), 17));
  };
  m.on("click", (e) => alMarcar({ lat: e.latlng.lat, lng: e.latlng.lng }));
  // La rueda solo acerca cuando el mapa está en uso; si no, impediría bajar por la página.
  m.on("focus", () => m.scrollWheelZoom.enable());
  m.on("blur", () => m.scrollWheelZoom.disable());
  if (inicial) poner(inicial, false);
  return { poner, quitarPin: () => { pin?.remove(); pin = null; }, centrar: (p, z) => m.setView(p, z), destruir: () => m.remove() };
}
