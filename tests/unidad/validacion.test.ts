import { describe, expect, it } from "vitest";
import { dinero, dineroCorto, fechaHora, telefono } from "@/lib/formato";
import { esPrivada, rutaSegura } from "@/lib/rutas";
import { esquemaClave, esquemaNegocio, esquemaRegistro, estadoInvalido } from "@/lib/validacion";

describe("formato", () => {
  it("muestra pesos dominicanos", () => {
    expect(dinero(125000)).toBe("RD$\u00a01,250.00");
    expect(dineroCorto(125000)).toBe("RD$\u00a01,250");
    expect(dineroCorto(125050)).toBe("RD$\u00a01,250.50");
    expect(dinero(5)).toBe("RD$\u00a00.05");
    expect(dinero(-45050)).toBe("-RD$\u00a0450.50");
  });
  it("muestra teléfono y hora de Santo Domingo", () => {
    expect(telefono("8095551234")).toBe("809-555-1234");
    expect(fechaHora("2026-01-02T02:30:00Z")).toContain("1 ene 2026");
  });
});

describe("validación", () => {
  const registro = { nombre: "Ana", telefono: "+1 (809) 555-1234", correo: " ANA@Ejemplo.com ", clave: "12345678" };
  it("normaliza teléfono y correo", () => {
    expect(esquemaRegistro.parse(registro)).toMatchObject({ telefono: "8095551234", correo: "ana@ejemplo.com" });
  });
  it.each(["5551234", "2125551234", "80955512345"])("rechaza el teléfono %s", (t) => {
    expect(esquemaRegistro.safeParse({ ...registro, telefono: t }).success).toBe(false);
  });
  it.each([["131-23456-7", true], ["001-1234567-8", true], ["12345", false], ["1234567890", false]])("documento %s: %s", (documento, ok) => {
    const r = esquemaNegocio.safeParse({ nombre: "Colmado", documento, telefono: "8295551234", direccion: "Calle 1", tipo: "Colmado" });
    expect(r.success).toBe(ok);
  });
  it("exige que las contraseñas coincidan", () => {
    expect(esquemaClave.safeParse({ clave: "12345678", repetir: "12345679" }).success).toBe(false);
  });
  it("nunca devuelve la contraseña al formulario", () => {
    const form = new FormData();
    form.set("correo", "malo");
    form.set("clave", "secreta");
    const r = esquemaRegistro.safeParse(Object.fromEntries(form));
    expect(JSON.stringify(estadoInvalido(r.error!, form))).not.toContain("secreta");
  });
});

describe("rutas", () => {
  it("solo vuelve a rutas internas", () => {
    expect(rutaSegura("/cuenta/negocio?a=1")).toBe("/cuenta/negocio?a=1");
    for (const mala of ["https://malo.com", "//malo.com", "/\\malo.com", "/.//malo.com", "javascript:alert(1)", undefined, ["/a"], "/\n/malo.com"]) {
      expect(rutaSegura(mala)).toBe("/cuenta");
    }
  });
  it("reconoce rutas privadas", () => {
    expect(["/admin", "/admin/pedidos", "/cuenta", "/reparto"].every(esPrivada)).toBe(true);
    expect(["/", "/administrar", "/categorias"].some(esPrivada)).toBe(false);
  });
});
