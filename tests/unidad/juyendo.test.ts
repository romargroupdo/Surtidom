import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { armarPaquete, articulosDe, camposDocumento, documento, esquemaEnvio, esquemaPaquete, firmaValida, motivoDe, soloNecesario } from "@/lib/juyendo-datos";
import { readdirSync, readFileSync } from "node:fs";
import { CENTROS, leerUbicacion } from "@/lib/ubicacion";

describe("firma de los avisos", () => {
  const secreto = "whsec_prueba", cuerpo = '{"id":"evt_1","n":"ñ"}', ahora = 1_790_772_003_000, t = ahora / 1000;
  const firmar = (s = secreto, c = cuerpo, x = t) => `t=${x},v1=${createHmac("sha256", s).update(`${x}.${c}`).digest("hex")}`;
  it("acepta la correcta y rechaza otra clave, otro cuerpo, una vieja o una mal escrita", () => {
    expect(firmaValida(secreto, firmar(), cuerpo, ahora)).toBe(true);
    for (const f of [firmar("otro"), firmar(secreto, "{}"), firmar(secreto, cuerpo, t - 301), firmar(secreto, cuerpo, t + 301), null, "", "t=1", `t=${t},v1=abc`]) expect(firmaValida(secreto, f, cuerpo, ahora)).toBe(false);
    expect(firmaValida("", firmar(""), cuerpo, ahora)).toBe(false);
  });
});
describe("ubicación", () => {
  it.each([
    ["19.2221, -70.5296", 19.2221, -70.5296], ["(18.48,-69.93)", 18.48, -69.93],
    ["https://www.google.com/maps?q=19.2221,-70.5296", 19.2221, -70.5296], ["https://www.google.com/maps/search/?api=1&query=19.2221%2C-70.5296", 19.2221, -70.5296],
    ["https://www.google.com/maps/place/X/@18.4,-69.9,17z/data=!3m1!4b1!8m2!3d18.4861!4d-69.9312", 18.4861, -69.9312], ["https://www.google.com/maps/@18.4,-69.9,17z", 18.4, -69.9],
  ])("%s", (v, lat, lng) => expect(leerUbicacion(v)).toEqual({ lat, lng }));
  it("rechaza otro país, enlaces cortos y texto", () => {
    for (const v of ["40.71, -74.00", "https://maps.app.goo.gl/abc", "La Vega", "", "%E0%A4%A"]) expect(leerUbicacion(v)).toBeNull();
  });
});
it("el mapa abre dentro del país en las 32 provincias", () => {
  expect(Object.keys(CENTROS)).toHaveLength(32);
  for (const [p, c] of Object.entries(CENTROS)) expect(leerUbicacion(c.join(", ")), p).not.toBeNull();
});
describe("datos del envío", () => {
  it("distingue cédula de pasaporte", () => {
    expect(camposDocumento(documento.parse("402-1234567-8"))).toEqual({ cedula: "40212345678" });
    expect(camposDocumento(documento.parse("ab 123456"))).toEqual({ pasaporte: "AB123456" });
    for (const v of ["", "123", "123456789", "402-1234567-89"]) expect(documento.safeParse(v).success, v).toBe(false);
  });
  it("valida peso y medidas", () => {
    const p = { pedido: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", documento: "40212345678", ubicacion: "19.2,-70.5", peso: "1,5", largo: "30", ancho: "20", alto: "10" };
    expect(esquemaPaquete.parse(p).peso).toBe(1.5);
    for (const x of [{ peso: "0" }, { peso: "" }, { peso: "501" }, { alto: "301" }, { alto: "abc" }]) expect(esquemaPaquete.safeParse({ ...p, ...x }).success).toBe(false);
  });
  it("declara exactamente lo que pagó el cliente", () => {
    const i = (n: number, c: number) => ({ product_name: `P${n}`, variant_name: "Única", quantity: 1, line_total_cents: c });
    const a = articulosDe([i(1, 3333), i(2, 3333), i(3, 3334)], 1001);
    expect(a.reduce((s, x) => s + Math.round(x.valor * 100), 0)).toBe(8999);
    expect(articulosDe(Array.from({ length: 31 }, (_, n) => i(n, 100)), 0)).toEqual([{ descripcion: "Artículos del pedido", valor: 31 }]);
    expect(articulosDe([i(1, 100)], 100)[0].valor).toBeGreaterThan(0);
  });
  it("no guarda datos personales ni la etiqueta, y encuentra el motivo", () => {
    const e = esquemaEnvio.parse({ id: "a", confirmacion: "confirmado", codigo_orden: "EN000000062R", estado: { codigo: "entrega_fallida", nombre: "Entrega fallida", actualizado_en: "2026-09-30T08:40:00-04:00" }, destinatario: { cedula: "40212345678" }, etiqueta: { base64: "JVBER" }, historial: [{ estado: "entrega_fallida", motivo: "vieja" }, { estado: "en_ruta_entrega" }, { estado: "entrega_fallida", motivo: "No estaba" }] });
    expect(JSON.stringify(soloNecesario(e))).not.toMatch(/40212345678|JVBER/);
    expect(motivoDe(e)).toBe("No estaba");
  });
});

describe("paquete estimado de una compra", () => {
  const base = { peso: 0.5, largo: 20, ancho: 15, alto: 10 };
  const p = (cantidad: number, gramos: number, l: number | null = null, a: number | null = null, h: number | null = null) => ({ cantidad, gramos, largo: l, ancho: a, alto: h });
  it("una unidad conserva sus medidas, sin importar el orden", () => expect(armarPaquete([p(1, 1000, 10, 30, 20)], base)).toEqual({ peso: 1, largo: 30, ancho: 20, alto: 10 }));
  it("sin peso o sin medidas usa el paquete por defecto", () => expect(armarPaquete([p(1, 0)], base)).toEqual(base));
  it("nunca cobra de menos volumen ni peso, ni deja fuera la pieza más larga", () => {
    const b = armarPaquete([p(7, 333, 100, 5, 4), p(3, 50, 12, 12, 12)], base)!;
    expect(b.largo * b.ancho * b.alto).toBeGreaterThanOrEqual(7 * 2000 + 3 * 1728);
    expect([b.largo, b.ancho, b.alto]).toEqual([100, 13.9, 13.9]);
    expect(b.peso).toBe(2.49);
  });
  it("avisa cuando Juyendo no lo admite", () => { expect(armarPaquete([p(600, 1000)], base)).toBeNull(); expect(armarPaquete([], base)).toBeNull(); });
});
it("cada municipio tiene su lista de sectores, sin repetidos ni nombres que la base rechace", () => {
  const archivos = readdirSync("public/sectores");
  expect(archivos).toHaveLength(155);
  for (const a of archivos) {
    const l = JSON.parse(readFileSync(`public/sectores/${a}`, "utf8")) as string[];
    expect(l.length, a).toBeGreaterThan(10);
    expect(new Set(l).size, a).toBe(l.length);
    expect(l.every((x) => x.length >= 2 && x.length <= 80), a).toBe(true);
  }
});
