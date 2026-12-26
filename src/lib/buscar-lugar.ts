import type { Punto } from "@/lib/ubicacion";

/** Buscador gratuito de direcciones con datos de OpenStreetMap (photon.komoot.io). No garantiza servicio: quien llama debe seguir sin él. */
const SERVICIO = "https://photon.komoot.io";
/** `calle` y `numero` quedan vacíos si no se saben: no se adivinan. */
export type Lugar = { valor: string; texto: string; detalle?: string; barrio?: string; calle: string; numero: string; punto: Punto };
type Propiedades = Partial<Record<"name" | "street" | "housenumber" | "locality" | "district" | "city" | "type" | "countrycode", string>>;
export type Rasgo = { properties: Propiedades; geometry: { coordinates: [number, number] } };

/** Casi ninguna casa del país tiene número en el mapa: se busca la calle y el número se conserva aparte. "Calle 12" sí es un nombre. */
export function separarNumero(texto: string): [string, string] {
  const m = /^(.+?),?\s+(?:#|no\.?\s*|núm\.?\s*)?(\d{1,5}\s?-?[a-z]?)$/i.exec(texto.trim());
  return m && m[1].trim().split(/\s+/).length > 1 && !/\b(calle|km|kilómetro|kilometro|autopista|carretera|avenida|av\.?)$/i.test(m[1]) ? [m[1], m[2].trim()] : [texto.trim(), ""];
}
export function aLugares(rasgos: Rasgo[], numero = ""): Lugar[] {
  const vistos = new Set<string>();
  return rasgos.flatMap(({ properties: p, geometry: { coordinates: [lng, lat] } }) => {
    if (p.countrycode !== "DO") return [];
    const esCalle = p.type === "street", calle = (esCalle ? p.name : p.street) ?? "", suyo = p.housenumber ?? (esCalle ? numero : "");
    const nombre = esCalle || !p.name ? [calle, suyo].filter(Boolean).join(" ") : p.name;
    const detalle = [...new Set([esCalle || !p.name ? "" : calle, p.locality ?? p.district, p.city].filter((x): x is string => Boolean(x) && x !== nombre))].join(", ");
    const valor = [nombre, detalle].filter(Boolean).join(", ");
    if (!nombre || vistos.has(valor)) return [];
    vistos.add(valor);
    return [{ valor, texto: nombre, detalle, barrio: p.locality ?? p.district, calle: calle.slice(0, 120), numero: suyo.slice(0, 40), punto: { lat, lng } }];
  });
}
async function pedir(ruta: string, q: [string, string | number][], limite = 6000): Promise<Rasgo[]> {
  const r = await fetch(`${SERVICIO}${ruta}?${new URLSearchParams(q.map(([k, v]) => [k, String(v)]))}`, { signal: AbortSignal.timeout(limite), credentials: "omit" });
  if (!r.ok) throw new Error(`Buscador ${r.status}`);
  return (await r.json()).features;
}
const recientes = new Map<string, Promise<Lugar[]>>();
export function buscarLugares(texto: string, cerca?: [number, number]): Promise<Lugar[]> {
  const [q, numero] = separarNumero(texto), clave = `${q}|${numero}|${cerca}`;
  const ya = recientes.get(clave);
  if (ya) return ya;
  const p = pedir("/api/", [["q", q], ["limit", 8], ["bbox", "-72.1,17.4,-68.2,20.0"], ...(cerca ? ([["lat", cerca[0]], ["lon", cerca[1]], ["zoom", 13], ["location_bias_scale", 0.1]] as [string, number][]) : [])]).then((r) => aLugares(r, numero).slice(0, 6));
  if (recientes.size > 60) recientes.clear();
  recientes.set(clave, p);
  p.catch(() => recientes.delete(clave));
  return p;
}
/**
 * Dirección de un punto. `calle` es la que está dibujada bajo el pin y manda: el buscador mide hasta el centro de cada calle
 * y puede dar la vecina, así que solo aporta el barrio y la ciudad. Sin ella, se respeta `antes` si sigue cerca.
 */
export async function direccionEn(p: Punto, calle: string | null, antes = ""): Promise<Lugar | null> {
  const l = await pedir("/reverse", [["lat", p.lat], ["lon", p.lng], ["limit", 5], ["layer", "street"]]).then((r) => aLugares(r), () => []);
  if (!calle) return l.find((x) => x.calle === antes) ?? l[0] ?? null;
  const cerca = l.find((x) => x.calle === calle) ?? l[0], detalle = cerca?.detalle;
  return { valor: [calle, detalle].filter(Boolean).join(", "), texto: calle, detalle, barrio: cerca?.barrio, calle: calle.slice(0, 120), numero: "", punto: p };
}
type Linea = { nombre: unknown; geometria: { type: string; coordinates?: unknown } };
/** La calle con nombre cuyo trazo pasa más cerca del punto, hasta 120 metros. */
export function calleMasCercana(lineas: Linea[], p: Punto, maximo = 120): string | null {
  const g = Math.PI / 180, mx = 6_371_000 * g * Math.cos(p.lat * g), my = 6_371_000 * g;
  let mejor: string | null = null, menor = maximo;
  for (const { nombre, geometria: { type, coordinates } } of lineas) {
    if (typeof nombre !== "string" || !nombre.trim()) continue;
    const trazos = (type === "LineString" ? [coordinates] : type === "MultiLineString" ? coordinates : []) as [number, number][][];
    for (const t of trazos) for (let i = 1; i < t.length; i++) {
      const [ax, ay, bx, by] = [(t[i - 1][0] - p.lng) * mx, (t[i - 1][1] - p.lat) * my, (t[i][0] - p.lng) * mx, (t[i][1] - p.lat) * my];
      const dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + k * dx, ay + k * dy);
      if (d < menor) { menor = d; mejor = nombre.trim(); }
    }
  }
  return mejor;
}
/** Dónde queda un sector o municipio, para acercar el mapa sin poner el pin. Lejos de la provincia sería otro del mismo nombre. */
export async function buscarZona(nombre: string, cerca: [number, number]): Promise<[number, number] | null> {
  const r = await pedir("/api/", [["q", nombre], ["limit", 5], ["bbox", "-72.1,17.4,-68.2,20.0"], ["lat", cerca[0]], ["lon", cerca[1]], ["zoom", 11], ...["district", "locality", "city"].map((x) => ["layer", x] as [string, string])]);
  const p = aLugares(r).map((l) => l.punto).find((x) => metros(x, { lat: cerca[0], lng: cerca[1] }) < 70_000);
  return p ? [p.lat, p.lng] : null;
}
export function metros(a: Punto, b: Punto) {
  const g = Math.PI / 180, x = (b.lng - a.lng) * g * Math.cos(((a.lat + b.lat) / 2) * g), y = (b.lat - a.lat) * g;
  return Math.hypot(x, y) * 6_371_000;
}
