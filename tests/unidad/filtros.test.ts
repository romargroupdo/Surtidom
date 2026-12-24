import { describe, expect, it } from "vitest";
import { leerFiltros, rutaConFiltros } from "@/lib/filtros";

describe("filtros de la dirección", () => {
  it("ignora lo que no es válido", () => {
    expect(leerFiltros({ min: "-5", max: "abc", orden: "toString", solo: "x", pagina: "0", marca: "A'; drop", disponibles: "si" }))
      .toEqual({ q: "", marcas: [], min: null, max: null, disponibles: false, solo: null, orden: "relevancia", pagina: 1 });
  });
  it("corrige un rango invertido y va y vuelve sin perder datos", () => {
    const f = leerFiltros({ q: " cable ", marca: ["b", "a", "a"], min: "500", max: "100", disponibles: "1", orden: "precio_asc", pagina: "2" });
    expect(f).toMatchObject({ q: "cable", marcas: ["a", "b"], min: 100, max: 500 });
    const url = new URL(rutaConFiltros("/buscar", f), "http://x");
    expect(leerFiltros({ ...Object.fromEntries(url.searchParams), marca: url.searchParams.getAll("marca") })).toEqual(f);
    expect(rutaConFiltros("/buscar", leerFiltros({}))).toBe("/buscar");
  });
});
