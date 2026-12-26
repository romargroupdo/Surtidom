import { describe, expect, it } from "vitest";
import { codificarCarrito, decodificarCarrito, MAX_ARTICULOS, sumar } from "@/lib/carrito-cookie";
import { esquemaDireccion, esquemaFiscal } from "@/lib/validacion";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("cookie del carrito", () => {
  it("va y vuelve, y el carrito más grande cabe en una cookie", () => {
    const items = Array.from({ length: MAX_ARTICULOS }, (_, i) => ({ id: id(i), cantidad: 99999 }));
    const texto = codificarCarrito(items);
    expect(texto.length).toBeLessThan(3800);
    expect(decodificarCarrito(texto)).toEqual(items);
  });
  it("descarta lo alterado y conserva lo bueno", () => {
    const bueno = codificarCarrito([{ id: id(1), cantidad: 2 }]);
    for (const malo of ["", "x", `${bueno.split(":")[0]}:0`, `${bueno.split(":")[0]}:-1`, `${bueno.split(":")[0]}:1e5`, `${bueno.split(":")[0]}:100000`]) {
      expect(decodificarCarrito(malo), malo).toEqual([]);
      expect(decodificarCarrito(`${malo}.${bueno}`)).toEqual([{ id: id(1), cantidad: 2 }]);
    }
    expect(decodificarCarrito(undefined)).toEqual([]);
  });
  it("no pasa del máximo por artículo", () => expect(sumar(99990, 50)).toBe(99999));
});

describe("dirección y comprobante", () => {
  const base = { municipio: "DO080101", sector: "Mirador Sur", calle: "Calle 1", numero: "4", referencia: "Portón negro" };
  it("el pin es obligatorio, completo y dentro del país", () => {
    for (const x of [{}, { latitud: "", longitud: "" }]) expect(esquemaDireccion.safeParse({ ...base, ...x }).error?.issues[0]).toMatchObject({ path: ["latitud"], message: "Pon el pin en el mapa, donde se entrega" });
    expect(esquemaDireccion.parse({ ...base, latitud: "18.45", longitud: "-69.95" })).toMatchObject({ latitud: 18.45, longitud: -69.95 });
    expect(esquemaDireccion.safeParse({ ...base, latitud: "18.45", longitud: "" }).success).toBe(false);
    expect(esquemaDireccion.safeParse({ ...base, latitud: "40.4", longitud: "-3.7" }).success).toBe(false);
  });
  it("exige la referencia y un RNC válido", () => {
    expect(esquemaDireccion.safeParse({ ...base, referencia: " " }).success).toBe(false);
    expect(esquemaFiscal.parse({ tipo: "credito_fiscal", documento: "131-00000-1", razon: "Negocio SRL" }).documento).toBe("131000001");
    expect(esquemaFiscal.safeParse({ tipo: "consumo", documento: "1", razon: "" }).success).toBe(false);
  });
});
