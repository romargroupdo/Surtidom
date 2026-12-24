export const ORDENES = {
  relevancia: "Más relevantes",
  nuevos: "Más nuevos",
  precio_asc: "Precio: menor a mayor",
  precio_desc: "Precio: mayor a menor",
  vendidos: "Más vendidos",
} as const;
export type Orden = keyof typeof ORDENES;
export const POR_PAGINA = 24;

export type Filtros = {
  q: string;
  marcas: string[];
  /** En pesos, como los escribe el cliente. */
  min: number | null;
  max: number | null;
  disponibles: boolean;
  solo: "ofertas" | "combos" | null;
  orden: Orden;
  pagina: number;
};
type Parametros = Record<string, string | string[] | undefined>;

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const monto = (v: string) => (/^\d{1,7}$/.test(v) ? Number(v) : null);

/** Lee la dirección sin confiar en ella: lo que no es válido se ignora. */
export function leerFiltros(p: Parametros): Filtros {
  const orden = uno(p.orden);
  const solo = uno(p.solo);
  const pagina = uno(p.pagina);
  let min = monto(uno(p.min));
  let max = monto(uno(p.max));
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return {
    q: uno(p.q).trim().slice(0, 80),
    marcas: [...new Set([p.marca ?? []].flat())].filter((m) => /^[a-z0-9-]{1,60}$/.test(m)).slice(0, 20).sort(),
    min,
    max,
    disponibles: uno(p.disponibles) === "1",
    solo: solo === "ofertas" || solo === "combos" ? solo : null,
    orden: Object.hasOwn(ORDENES, orden) ? (orden as Orden) : "relevancia",
    pagina: /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1,
  };
}

export function rutaConFiltros(ruta: string, f: Partial<Filtros>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.solo) p.set("solo", f.solo);
  f.marcas?.forEach((m) => p.append("marca", m));
  if (f.min != null) p.set("min", String(f.min));
  if (f.max != null) p.set("max", String(f.max));
  if (f.disponibles) p.set("disponibles", "1");
  if (f.orden && f.orden !== "relevancia") p.set("orden", f.orden);
  if (f.pagina && f.pagina > 1) p.set("pagina", String(f.pagina));
  return p.size ? `${ruta}?${p}` : ruta;
}
