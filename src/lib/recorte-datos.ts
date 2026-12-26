/** Cuentas del recorte de fotos, sin nada del navegador para poder probarlas. Los datos van como RGBA. */
export const LADO_FOTO = 1200;
export const MARGEN_FOTO = 0.05;

/** ¿Ya viene sin fondo? Entonces no se vuelve a recortar. */
export function yaRecortada(d: Uint8ClampedArray): boolean {
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 16) n++;
  return n > d.length / 4 * 0.05;
}
/** Limpia los bordes: lo casi transparente llevaba el color del fondo y se vería como un halo. */
export function afinar(d: Uint8ClampedArray) {
  for (let i = 3; i < d.length; i += 4) d[i] = ((d[i] / 255 - 0.2) / 0.65) * 255;
}
/** Rectángulo que ocupa el producto. null si no quedó casi nada: no se reconoció. */
export function caja(d: Uint8ClampedArray, ancho: number, alto: number) {
  let x0 = ancho, y0 = alto, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) if (d[(y * ancho + x) * 4 + 3] > 100) {
    n++;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return n < ancho * alto * 0.005 ? null : { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
}
/** Dónde dibujar el producto para que quede centrado, con el mismo margen en todas las fotos. */
export function encuadre(c: { ancho: number; alto: number }) {
  const escala = Math.min((LADO_FOTO * (1 - 2 * MARGEN_FOTO)) / Math.max(c.ancho, c.alto), 2.5);
  const ancho = c.ancho * escala, alto = c.alto * escala;
  return { x: (LADO_FOTO - ancho) / 2, y: (LADO_FOTO - alto) / 2, ancho, alto };
}
/** Borra la zona de color parecido que toca el punto. Devuelve cuántos puntos quitó. */
export function borrarZona(d: Uint8ClampedArray, ancho: number, alto: number, px: number, py: number, tolerancia = 42): number {
  const inicio = py * ancho + px;
  if (d[inicio * 4 + 3] < 16) return 0;
  const visto = new Uint8Array(ancho * alto), pila = [inicio], tope = tolerancia ** 2 * 3;
  // Cada punto se compara con su vecino y con el inicial: sigue un fondo degradado sin colarse al producto.
  const parecido = (a: number, b: number, t: number) => (d[a] - d[b]) ** 2 + (d[a + 1] - d[b + 1]) ** 2 + (d[a + 2] - d[b + 2]) ** 2 <= t;
  let n = 0;
  visto[inicio] = 1;
  const quitar: number[] = [];
  while (pila.length) {
    const i = pila.pop()!, x = i % ancho;
    quitar.push(i);
    n++;
    for (const v of [x > 0 ? i - 1 : -1, x < ancho - 1 ? i + 1 : -1, i - ancho, i + ancho]) {
      if (v < 0 || v >= visto.length || visto[v] || d[v * 4 + 3] < 16) continue;
      if (!parecido(v * 4, i * 4, tope / 6) || !parecido(v * 4, inicio * 4, tope)) continue;
      visto[v] = 1;
      pila.push(v);
    }
  }
  for (const i of quitar) d[i * 4 + 3] = 0;
  return n;
}
