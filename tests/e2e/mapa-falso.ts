import type { BrowserContext, Page } from "@playwright/test";

/** Sustituye los servicios del mapa: las pruebas no dependen de ellos ni les cargan trabajo. Con `caido`, queda el mapa de respaldo. */
export async function mapaFalso(donde: Page | BrowserContext, { caido = false, lugares = [] as object[], calles = [] as object[], pedidos = [] as URL[] } = {}) {
  await donde.route("https://tiles.openfreemap.org/**", (r) => caido ? r.fulfill({ status: 503 }) : r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "f", type: "background", paint: { "background-color": "#e8eee4" } }] } }));
  await donde.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }));
  await donde.route("https://photon.komoot.io/**", (r) => {
    const u = new URL(r.request().url());
    pedidos.push(u);
    return r.fulfill({ json: { features: u.pathname === "/reverse" ? calles : lugares } });
  });
}
export const rasgo = (lat: number, lng: number, properties: object) => ({ properties: { countrycode: "DO", city: "La Vega", ...properties }, geometry: { coordinates: [lng, lat] } });
