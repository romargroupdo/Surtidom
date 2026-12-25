import { describe, expect, it } from "vitest";
import { alCambiarCosto, conGanancia, conPrecio, gananciaDe, precioDesde } from "@/lib/ganancia";

describe("ganancia", () => {
  it("calcula el precio con ITBIS y vuelve a la misma ganancia", () => {
    expect(precioDesde("100", "50", "18")).toBe("177.00");
    expect(gananciaDe("100", "177.00", "18")).toEqual({ centavos: 5000, porcentaje: "50" });
    expect(precioDesde("RD$ 1,250.00", "20%", "0")).toBe("1500.00");
  });
  it("redondea al peso desde RD$ 20 y deja centavos por debajo", () => {
    expect(precioDesde("85.50", "10", "18")).toBe("111.00");
    expect(precioDesde("2", "30", "18")).toBe("3.07");
  });
  it("muestra pérdidas y calla cuando falta un dato", () => {
    expect(gananciaDe("100", "110", "18")!.centavos).toBeLessThan(0);
    expect([gananciaDe("", "110", "18"), gananciaDe("100", "", "18"), gananciaDe("100", "1.250,50", "18")]).toEqual([null, null, null]);
    expect([precioDesde("", "20", "18"), precioDesde("0", "20", "18"), precioDesde("100", "-5", "18")]).toEqual(["", "", ""]);
  });
  it("al cambiar el costo respeta lo último que se escribió", () => {
    const precio = conPrecio("177", "100", "18");
    expect(alCambiarCosto(precio, "120", "18")).toEqual({ precio: "177", ganancia: "25", manda: "precio" });
    const pct = conGanancia("50", precio, "100", "18");
    expect(alCambiarCosto(pct, "200", "18").precio).toBe("354.00");
    expect(alCambiarCosto(alCambiarCosto(pct, "", "18"), "200", "18").precio).toBe("354.00");
    expect(conGanancia("", pct, "100", "18")).toEqual({ precio: "177.00", ganancia: "", manda: "precio" });
  });
});
