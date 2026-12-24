/** El carrito del visitante vive en una cookie de su navegador: solo variantes y cantidades, nunca precios. */
export type ItemCarrito = { id: string; cantidad: number };
export const MAX_CANTIDAD = 99999;
export const MAX_ARTICULOS = 50;

export const codificarCarrito = (items: ItemCarrito[]) =>
  items.map((i) => `${i.id.replaceAll("-", "")}:${i.cantidad}`).join(".");

/** Descarta en silencio todo lo que no tenga la forma esperada. */
export function decodificarCarrito(valor: string | undefined): ItemCarrito[] {
  const vistos = new Map<string, number>();
  for (const parte of (valor ?? "").slice(0, 4096).split(".")) {
    const m = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12}):([1-9]\d{0,4})$/.exec(parte);
    if (m && vistos.size < MAX_ARTICULOS) vistos.set(m.slice(1, 6).join("-"), Number(m[6]));
  }
  return [...vistos].map(([id, cantidad]) => ({ id, cantidad }));
}

export const sumar = (actual: number, mas: number) => Math.min(actual + mas, MAX_CANTIDAD);
