/** Precio y ganancia, con el mismo criterio de Reportes: ganancia = precio sin ITBIS menos costo. Todo en centavos. */
const numero = (t: string) => {
  const s = t.replace(/RD\$|%|\s/gi, "");
  return /^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(s) ? Number(s.replaceAll(",", "")) : null;
};
const centavos = (t: string) => { const n = numero(t); return n === null || n <= 0 ? null : Math.round(n * 100); };

/** De costo y % a precio con ITBIS. Desde RD$ 20 redondea al peso. */
export function precioDesde(costo: string, porcentaje: string, itbis: string): string {
  const c = centavos(costo), g = numero(porcentaje), i = numero(itbis);
  if (c === null || g === null || i === null) return "";
  const p = c * (1 + g / 100) * (1 + i / 100);
  return ((p >= 2000 ? Math.round(p / 100) * 100 : Math.round(p)) / 100).toFixed(2).replace(/\.00$/, "");
}
export function gananciaDe(costo: string, precio: string, itbis: string): { centavos: number; porcentaje: string } | null {
  const c = centavos(costo), p = centavos(precio), i = numero(itbis);
  if (c === null || p === null || i === null) return null;
  const g = Math.round(p / (1 + i / 100)) - c;
  return { centavos: g, porcentaje: String(Math.round((g / c) * 1000) / 10) };
}

/** Un precio y su %. Manda lo último que se escribió: al cambiar el costo se recalcula el otro. */
export type Margen = { precio: string; ganancia: string; manda: "precio" | "ganancia" };
export const conPrecio = (precio: string, costo: string, itbis: string): Margen => ({ precio, ganancia: gananciaDe(costo, precio, itbis)?.porcentaje ?? "", manda: "precio" });
export const conGanancia = (ganancia: string, m: Margen, costo: string, itbis: string): Margen =>
  ganancia.trim() ? { precio: precioDesde(costo, ganancia, itbis), ganancia, manda: "ganancia" } : { precio: m.precio, ganancia: "", manda: "precio" };
export const alCambiarCosto = (m: Margen, costo: string, itbis: string): Margen => (m.manda === "ganancia" ? conGanancia(m.ganancia, m, costo, itbis) : conPrecio(m.precio, costo, itbis));
