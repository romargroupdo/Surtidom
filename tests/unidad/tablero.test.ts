import { describe, expect, it } from "vitest";
import { anteriorDe, cambio, conOtras, marcas, pesosCortos, porDiaSemana, tramos } from "@/lib/tablero";

const v = (t: string, total: number) => ({ t, total, ganancia: total / 2, pedidos: 1 });
describe("período con el que se compara", () => {
  it.each([
    ["2026-12-25", "2026-12-25", "2026-12-24", "2026-12-24"], // un día: el anterior
    ["2026-12-19", "2026-12-25", "2026-12-12", "2026-12-18"], // siete días: los siete de antes
    ["2026-12-01", "2026-12-25", "2026-11-01", "2026-11-25"], // mes en curso: los mismos días
    ["2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31"], // mes completo: el mes completo
    ["2027-03-01", "2027-03-30", "2027-02-01", "2027-02-28"], // febrero es más corto
    ["2027-01-01", "2027-01-15", "2026-12-01", "2026-12-15"], // cruza el año
    ["2028-01-01", "2028-02-29", "2027-01-01", "2027-02-28"], // bisiesto
  ])("%s a %s", (desde, hasta, a, b) => expect(anteriorDe({ desde, hasta })).toEqual({ desde: a, hasta: b }));
});
describe("tramos del gráfico", () => {
  it("por día, con ceros, y null donde el mes anterior no llega", () => {
    const p = { desde: "2027-03-01", hasta: "2027-03-31" }, r = tramos({ serie: [v("2027-03-02", 500)], serie_anterior: [v("2027-02-02", 100)] }, p, anteriorDe(p));
    expect(r).toHaveLength(31);
    expect(r[0].ahora.total).toBe(0);
    expect([r[1].ahora.total, r[1].antes?.total]).toEqual([500, 100]);
    expect([r[27].antes?.total, r[28].antes]).toEqual([0, null]);
  });
  it("por semana y por mes no pierde ventas", () => {
    for (const [hasta, n] of [["2026-03-31", 13], ["2026-12-31", 12]] as const) {
      const p = { desde: "2026-01-01", hasta }, serie = [v("2026-01-01", 100), v("2026-02-15", 200), v(hasta, 400)];
      const r = tramos({ serie, serie_anterior: [] }, p, anteriorDe(p));
      expect(r).toHaveLength(n);
      expect(r.reduce((s, x) => s + x.ahora.total, 0)).toBe(700);
      expect(r.at(-1)!.ahora.total).toBeGreaterThanOrEqual(400);
    }
  });
  it("hoy llega solo hasta la hora actual de Santo Domingo; un día pasado trae las 24", () => {
    const ahora = Date.parse("2026-12-25T18:30:00Z"), hoy = { desde: "2026-12-25", hasta: "2026-12-25" }, ayer = { desde: "2026-12-24", hasta: "2026-12-24" };
    const r = tramos({ serie: [v("14", 900)], serie_anterior: [] }, hoy, ayer, ahora);
    expect([r.length, r.at(-1)!.ahora.total, r.at(-1)!.corto]).toEqual([15, 900, "2 pm"]);
    expect(tramos({ serie: [], serie_anterior: [] }, ayer, anteriorDe(ayer), ahora)).toHaveLength(24);
  });
});
describe("cifras", () => {
  it("cambio: no inventa un porcentaje si antes no hubo ventas", () => {
    expect([cambio(150, 100), cambio(50, 100), cambio(100, 100), cambio(100, 0), cambio(100, -50)]).toEqual([50, -50, 0, null, null]);
  });
  it("promedio por día de la semana divide entre los días que hubo, y necesita dos semanas", () => {
    const r = porDiaSemana([v("2026-12-07", 100), v("2026-12-14", 300)], { desde: "2026-12-07", hasta: "2026-12-20" });
    expect(r[0]).toEqual({ nombre: "Lunes", total: 200 });
    expect(r[6]).toEqual({ nombre: "Domingo", total: 0 });
    expect(porDiaSemana([], { desde: "2026-12-07", hasta: "2026-12-19" })).toEqual([]);
  });
  it("agrupa el resto en Otras sin perder dinero", () => {
    const r = conOtras(Array.from({ length: 9 }, (_, i) => ({ nombre: `C${i}`, total: 10 })));
    expect([r.length, r.at(-1), r.reduce((s, x) => s + x.total, 0)]).toEqual([6, { nombre: "Otras", total: 40 }, 90]);
  });
  it("el eje es redondo, incluye el cero y cubre los datos", () => {
    expect(marcas(0, 950)).toEqual([0, 250, 500, 750, 1000]);
    expect(marcas(0, 3, true)).toEqual([0, 1, 2, 3]);
    for (const [a, b] of [[0, 0], [-300, 700], [-500, -100], [0, 123456789], [0, 1000]]) {
      const m = marcas(a, b);
      expect(m).toContain(0);
      expect(m[0]).toBeLessThanOrEqual(a);
      expect(m.at(-1)).toBeGreaterThanOrEqual(b);
      expect(m.length).toBeLessThanOrEqual(8);
    }
  });
  it("abrevia los pesos con una sola unidad por eje", () => {
    expect([pesosCortos(500_000), pesosCortos(1_250_000), pesosCortos(500_000, 2_000_000), pesosCortos(150_000_000), pesosCortos(0, 2_000_000)]).toEqual(["5,000", "12.5 mil", "5 mil", "1.5 M", "0"]);
  });
});
