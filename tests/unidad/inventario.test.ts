import { describe, expect, it } from "vitest";
import { conSigno, diferencia } from "@/lib/inventario";

describe("conteo de inventario", () => {
  it.each([["18", -2], ["20", 0], ["25", 5], ["0", -20], [" 21 ", 1]])("contar %s cuando había 20", (texto, n) => expect(diferencia({ modo: "conteo", visto: 20, texto })).toBe(n));
  it.each(["", "-1", "2.5", "abc", "1000001"])("no acepta «%s» como conteo", (texto) => expect(diferencia({ modo: "conteo", visto: 20, texto })).toBeNull());
  it("lo que llega se suma, y vacío no cambia nada", () => {
    expect(diferencia({ modo: "entrada", visto: 20, texto: "6" })).toBe(6);
    expect(diferencia({ modo: "entrada", visto: 20, texto: "" })).toBe(0);
    expect(diferencia({ modo: "entrada", visto: 20, texto: "x" })).toBeNull();
  });
  it("muestra el signo", () => expect([3, -2, 0].map(conSigno)).toEqual(["+3", "−2", "0"]));
});
