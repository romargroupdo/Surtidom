import { describe, expect, it } from "vitest";
import { leerPeriodo, periodos, reporteCsv, tasa, type Reporte } from "@/lib/reportes";

const en = (iso: string) => Date.parse(iso);
describe("período", () => {
  it("usa el día de Santo Domingo, no el de UTC", () => {
    expect(periodos(en("2027-01-01T03:59:00Z")).hoy.desde).toBe("2026-12-31");
    expect(periodos(en("2027-01-01T04:00:00Z")).hoy.desde).toBe("2027-01-01");
  });
  it("mes pasado cruza el año y respeta los bisiestos", () => {
    expect(periodos(en("2027-01-15T12:00:00Z")).anterior).toMatchObject({ desde: "2026-12-01", hasta: "2026-12-31" });
    expect(periodos(en("2028-03-31T12:00:00Z")).anterior).toMatchObject({ desde: "2028-02-01", hasta: "2028-02-29" });
    expect(periodos(en("2028-03-02T12:00:00Z")).semana.desde).toBe("2028-02-25");
  });
  it("avisa si las fechas no sirven", () => {
    const hoy = en("2026-12-24T12:00:00Z"), leer = (a?: unknown, b?: unknown) => leerPeriodo(a, b, hoy);
    expect(leer()).toEqual({ desde: "2026-12-01", hasta: "2026-12-24" });
    expect(leer("2026-01-01", "2026-12-31")).toEqual({ desde: "2026-01-01", hasta: "2026-12-31" });
    for (const [a, b] of [["2026-02-30", "2026-03-01"], ["2026-03-02", "2026-03-01"], ["2024-01-01", "2026-01-01"], ["2026-01-01", undefined], [["x"], "2026-01-01"]]) expect(leer(a, b).error).toBeTruthy();
  });
});
describe("exportar", () => {
  const r = { productos: [{ producto: "=HYPERLINK(1)", variante: "A, B", sku: "X", unidades: 2, devueltas: 0, total: 125050, margen: -100, sin_costo: false }], zonas: [{ nombre: "Norte", pedidos: 1, total: 100, ganancia: 50, despachados: 3, rechazados: 1 }],
    clientes: [{ nombre: "invitado", pedidos: 1, total: 100, ganancia: 50, despachados: 0, rechazados: 0 }], pedidos: [] } as unknown as Reporte;
  it("deja los montos como números, incluso negativos, y neutraliza fórmulas", () => {
    expect(reporteCsv(r, "productos").split("\r\n")[1]).toBe(`'=HYPERLINK(1),"A, B",X,2,0,1250.5,-1,no`);
    expect(reporteCsv(r, "zonas").split("\r\n")[1]).toBe("Norte,1,1,0.5,3,1");
    expect(reporteCsv(r, "clientes").split("\r\n")[1]).toMatch(/^Invitados,/);
  });
  it("la tasa no divide entre cero", () => {
    expect([tasa(1, 3), tasa(1, 2), tasa(0, 0)]).toEqual(["33.3%", "50%", "Sin despachos"]);
  });
});
