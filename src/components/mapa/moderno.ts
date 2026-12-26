import "maplibre-gl/dist/maplibre-gl.css";
import { FullscreenControl, Map as Mapa, Marker, NavigationControl, setWorkerUrl, type LngLat } from "maplibre-gl";
import { PAIS, PIN, type Motor, type Opciones } from "@/components/mapa/motor";
import { calleMasCercana } from "@/lib/buscar-lugar";

const TEXTOS = {
  "NavigationControl.ZoomIn": "Acercar", "NavigationControl.ZoomOut": "Alejar", "FullscreenControl.Enter": "Pantalla completa", "FullscreenControl.Exit": "Salir de pantalla completa",
  "AttributionControl.ToggleAttribution": "Fuentes del mapa", "Map.Title": "Mapa", "Marker.Title": "Arrastra para ajustar",
  "CooperativeGesturesHandler.WindowsHelpText": "Usa Ctrl y la rueda para acercar el mapa", "CooperativeGesturesHandler.MacHelpText": "Usa ⌘ y la rueda para acercar el mapa", "CooperativeGesturesHandler.MobileHelpText": "Usa dos dedos para mover el mapa",
};
/** Mapa vectorial gratuito y sin clave (OpenFreeMap, datos de OpenStreetMap). Falla si no carga en 12 segundos o el equipo no puede dibujarlo. */
export async function mapaModerno(caja: HTMLElement, { inicial, centro, alMarcar }: Opciones, vigente: () => boolean): Promise<Motor> {
  setWorkerUrl(new URL("/mapa/obrero.mjs", location.origin).href);
  const estilo = await fetch("https://tiles.openfreemap.org/styles/liberty", { signal: AbortSignal.timeout(12_000), credentials: "omit" });
  if (!estilo.ok) throw new Error(`Mapa ${estilo.status}`);
  const style = await estilo.json();
  if (!vigente()) throw new Error("ya no hace falta");
  const dentro = document.createElement("div");
  dentro.style.height = "100%";
  caja.append(dentro);
  let m: Mapa;
  try {
    m = new Mapa({
      container: dentro, style, locale: TEXTOS, center: inicial ?? [(centro ?? PAIS)[1], (centro ?? PAIS)[0]], zoom: inicial ? 17 : centro ? 13 : 6.5, minZoom: 6, maxZoom: 20,
      maxBounds: [[-74, 16], [-66.5, 21.5]], cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true },
    });
  } catch (e) { dentro.remove(); throw e; }
  m.touchZoomRotate.disableRotation();
  m.keyboard.disableRotation();
  m.addControl(new FullscreenControl(), "top-right");
  m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
  let pin: Marker | null = null;
  const de = ({ lat, lng }: LngLat) => ({ lat, lng });
  const poner: Motor["poner"] = (p, centrar) => {
    if (pin) pin.setLngLat(p);
    else {
      const element = document.createElement("div");
      element.innerHTML = PIN;
      element.style.cursor = "grab";
      const nuevo = pin = new Marker({ element, draggable: true, anchor: "bottom", offset: [0, 2] }).setLngLat(p).addTo(m);
      let antes = nuevo.getLngLat();
      nuevo.on("dragstart", () => { antes = nuevo.getLngLat(); });
      nuevo.on("dragend", () => { if (!alMarcar(de(nuevo.getLngLat()))) nuevo.setLngLat(antes); });
    }
    if (centrar || m.getZoom() < 14) m.jumpTo({ center: p, zoom: Math.max(m.getZoom(), 17) });
  };
  m.on("click", (e) => { alMarcar(de(e.lngLat)); });
  if (inicial) poner(inicial, false);
  const calleEn: Motor["calleEn"] = async (p) => {
    // Los nombres de las calles pequeñas solo vienen de cerca, y hay que esperar a que lleguen.
    if (m.getZoom() < 14) return null;
    await new Promise<void>((listo) => { const t = setTimeout(listo, 4000); m.once("idle", () => { clearTimeout(t); listo(); }); m.triggerRepaint(); });
    if (!vigente()) return null;
    return calleMasCercana(m.querySourceFeatures("openmaptiles", { sourceLayer: "transportation_name" }).map((f) => ({ nombre: f.properties.name, geometria: f.geometry })), p);
  };
  return { poner, calleEn, quitarPin: () => { pin?.remove(); pin = null; }, centrar: ([lat, lng], zoom) => { m.jumpTo({ center: [lng, lat], zoom }); }, destruir: () => { m.remove(); dentro.remove(); } };
}
