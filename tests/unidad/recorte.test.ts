import { describe, expect, it } from "vitest";
import { afinar, borrarZona, caja, encuadre, LADO_FOTO, yaRecortada } from "@/lib/recorte-datos";

const lienzo = (n: number, color: number[]) => Uint8ClampedArray.from({ length: n * n * 4 }, (_, i) => color[i % 4]);
const cuadro = (d: Uint8ClampedArray, n: number, x: number, y: number, lado: number, color: number[]) => {
  for (let j = y; j < y + lado; j++) for (let i = x; i < x + lado; i++) color.forEach((c, k) => { d[(j * n + i) * 4 + k] = c; });
  return d;
};
describe("fotos de producto", () => {
  it("reconoce la que ya viene sin fondo", () => {
    expect(yaRecortada(lienzo(20, [9, 9, 9, 255]))).toBe(false);
    expect(yaRecortada(cuadro(lienzo(20, [0, 0, 0, 0]), 20, 5, 5, 10, [9, 9, 9, 255]))).toBe(true);
  });
  it("los bordes: lo casi vacío se borra y lo casi lleno queda firme", () => {
    const d = Uint8ClampedArray.from([0, 0, 0, 40, 0, 0, 0, 128, 0, 0, 0, 230]);
    afinar(d);
    expect([d[3], d[11]]).toEqual([0, 255]);
    expect(d[7]).toBeGreaterThan(60);
    expect(d[7]).toBeLessThan(200);
  });
  it("encuentra el producto y lo centra con el mismo margen", () => {
    const c = caja(cuadro(lienzo(40, [0, 0, 0, 0]), 40, 3, 7, 12, [1, 2, 3, 255]), 40, 40);
    expect(c).toEqual({ x: 3, y: 7, ancho: 12, alto: 12 });
    expect(caja(lienzo(40, [0, 0, 0, 0]), 40, 40)).toBeNull();
    expect(encuadre({ ancho: 2000, alto: 1000 })).toEqual({ x: 60, y: 330, ancho: 1080, alto: 540 });
    expect(encuadre({ ancho: 100, alto: 100 }).ancho).toBe(250); // no se estira tanto que se vea borrosa
    expect(LADO_FOTO).toBe(1200);
  });
  it("borrar restos quita solo la zona tocada", () => {
    const n = 30, d = cuadro(lienzo(n, [20, 20, 20, 255]), n, 10, 10, 10, [0, 150, 180, 255]);
    expect(borrarZona(d, n, n, 15, 15)).toBe(100);
    expect([d[(15 * n + 15) * 4 + 3], d[(5 * n + 5) * 4 + 3]]).toEqual([0, 255]);
    expect(borrarZona(d, n, n, 15, 15)).toBe(0);
  });
});
