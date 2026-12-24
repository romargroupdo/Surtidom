import { describe, expect, it } from "vitest";
import { itbisIncluido, precioUnitario, siguienteAhorro, type PreciosMayor } from "@/lib/precios";

const mayor: PreciosMayor = {
  minimo: 6, porCaja: null, especial: null,
  escalas: [{ desde: 6, hasta: 23, precio: 15000 }, { desde: 24, hasta: 99, precio: 13500 }, { desde: 100, hasta: null, precio: 12000 }],
};
const base = { detalle: 20000, vigente: 20000 };

describe("motor de precios", () => {
  it.each([
    [1, 20000, "detalle"], [5, 20000, "detalle"], [6, 15000, "escala"], [23, 15000, "escala"],
    [24, 13500, "escala"], [99, 13500, "escala"], [100, 12000, "escala"], [5000, 12000, "escala"],
  ])("negocio aprobado con %i unidades paga %i (%s)", (cantidad, precio, regla) => {
    expect(precioUnitario({ ...base, cantidad, mayor })).toEqual({ precio, regla });
  });
  it.each([5, 6, 23, 24, 99, 100])("sin datos al por mayor, %i unidades pagan al detalle", (cantidad) => {
    expect(precioUnitario({ ...base, cantidad })).toEqual({ precio: 20000, regla: "detalle" });
  });
  it("la oferta gana cuando es mejor que la escala, y nunca se paga más que el vigente", () => {
    const c = { detalle: 20000, vigente: 14000, mayor };
    expect(precioUnitario({ ...c, cantidad: 1 })).toEqual({ precio: 14000, regla: "oferta" });
    expect(precioUnitario({ ...c, cantidad: 6 })).toEqual({ precio: 14000, regla: "oferta" });
    expect(precioUnitario({ ...c, cantidad: 24 })).toEqual({ precio: 13500, regla: "escala" });
  });
  it("el precio especial va antes que la escala, respeta el mínimo y el tope al detalle", () => {
    expect(precioUnitario({ ...base, cantidad: 6, mayor: { ...mayor, especial: 13000 } })).toEqual({ precio: 13000, regla: "especial" });
    expect(precioUnitario({ ...base, cantidad: 5, mayor: { ...mayor, especial: 13000 } }).precio).toBe(20000);
    expect(precioUnitario({ ...base, cantidad: 6, mayor: { ...mayor, especial: 25000 } })).toEqual({ precio: 20000, regla: "detalle" });
  });
  it("las variantes del mismo producto suman para la escala", () => {
    expect(precioUnitario({ ...base, cantidad: 3, cantidadProducto: 6, mayor }).precio).toBe(15000);
  });
  it("por caja solo aplica en cajas completas", () => {
    const caja = { ...mayor, minimo: 12, porCaja: 12 };
    expect([11, 12, 13, 24].map((cantidad) => precioUnitario({ ...base, cantidad, mayor: caja }).precio)).toEqual([20000, 15000, 20000, 13500]);
  });
});

describe("cuánto falta para ahorrar", () => {
  it.each([[2, 4, 15000], [5, 1, 15000], [6, 18, 13500], [23, 1, 13500], [99, 1, 12000]])("con %i faltan %i para pagar %i", (cantidad, faltan, precio) => {
    expect(siguienteAhorro({ ...base, cantidad, mayor })).toEqual({ faltan, precio });
  });
  it("no sugiere nada en la última escala, a quien no es negocio, ni si la oferta ya es mejor", () => {
    expect(siguienteAhorro({ ...base, cantidad: 100, mayor })).toBeNull();
    expect(siguienteAhorro({ ...base, cantidad: 2 })).toBeNull();
    expect(siguienteAhorro({ detalle: 20000, vigente: 11000, cantidad: 2, mayor })).toBeNull();
  });
  it("salta la escala que no mejora la oferta, cuenta otras variantes y redondea a cajas", () => {
    expect(siguienteAhorro({ detalle: 20000, vigente: 14000, cantidad: 2, mayor })).toEqual({ faltan: 22, precio: 13500 });
    expect(siguienteAhorro({ ...base, cantidad: 2, cantidadProducto: 5, mayor })).toEqual({ faltan: 1, precio: 15000 });
    expect(siguienteAhorro({ ...base, cantidad: 13, mayor: { ...mayor, minimo: 12, porCaja: 12 } })).toEqual({ faltan: 11, precio: 13500 });
  });
});

it("separa el ITBIS incluido", () => {
  expect(itbisIncluido(118000, 0.18)).toBe(18000);
  expect(itbisIncluido(20000, 0)).toBe(0);
});
