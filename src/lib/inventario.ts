export type Modo = "conteo" | "entrada";
/** Lo escrito en una fila. `visto` es el total que mostraba la pantalla al empezar a contar. */
export type Cambio = { almacen: string; modo: Modo; variante: string; nombre: string; visto: number; texto: string };
export const claveCambio = (c: Pick<Cambio, "almacen" | "modo" | "variante">) => `${c.almacen}|${c.modo}|${c.variante}`;

/** Unidades que suma o resta un cambio; null si lo escrito no es un número entero. */
export function diferencia({ modo, visto, texto }: Pick<Cambio, "modo" | "visto" | "texto">): number | null {
  const t = texto.trim();
  if (modo === "entrada" && !t) return 0;
  if (!/^\d{1,7}$/.test(t) || Number(t) > 1_000_000) return null;
  return modo === "entrada" ? Number(t) : Number(t) - visto;
}
export const conSigno = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
