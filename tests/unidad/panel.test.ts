import { describe, expect, it } from "vitest";
import { enlaceWhatsapp, mensajeAviso } from "@/lib/avisos";
import { aCsv, celdaCsv, COLUMNAS, leerCsv, revisarImportacion, type Existente } from "@/lib/csv";
import { aFilaProducto, aSlug, enlaceInterno, esquemaCuentas, esquemaZona, fecha, paraCampoFecha, pesos } from "@/lib/validacion-panel";

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";

describe("montos y fechas del panel", () => {
  it.each([["1,250.50", 125050], ["RD$ 1,250", 125000], ["0.1", 10], ["19.99", 1999], ["1000", 100000]])("%s", (t, c) => expect(pesos().parse(t)).toBe(c));
  it.each(["1.250,50", "1,25", "-5", "10.005", "abc", ""])("rechaza %s", (t) => expect(pesos().safeParse(t).success).toBe(false));
  it("la hora escrita es la de Santo Domingo", () => {
    expect(fecha.parse("2026-12-24T20:30")).toBe("2026-12-25T00:30:00.000Z");
    expect(paraCampoFecha("2026-12-25T00:30:00Z")).toBe("2026-12-24T20:30");
    expect(fecha.parse("")).toBeUndefined();
  });
  it("los enlaces de banners no aceptan javascript ni otro sitio disfrazado", () => {
    for (const x of ["/", "/categorias/cables", "https://surtidom.com"]) expect(enlaceInterno.safeParse(x).success, x).toBe(true);
    for (const x of ["javascript:alert(1)", "//malo.example", "/\\malo.example", "http://x.com"]) expect(enlaceInterno.safeParse(x).success, x).toBe(false);
  });
  it("zonas y cuentas incompletas no pasan", () => {
    const z = { nombre: "Zona", costo: "200", min: "1", max: "2", metodo: "motorista", alRecibir: true, activa: true, areas: [{ municipio: "DO080101", sector: "" }] };
    expect(esquemaZona.safeParse(z).success).toBe(true);
    for (const mal of [{ min: "3" }, { areas: [] }, { kiloExtra: "50" }]) expect(esquemaZona.safeParse({ ...z, ...mal }).success).toBe(false);
    expect(esquemaCuentas.safeParse([{ banco: "", tipo: "Ahorro", numero: "1234", titular: "Ana" }]).success).toBe(false);
  });
});

describe("CSV", () => {
  it("lee comillas, saltos, punto y coma y BOM", () => {
    expect(leerCsv('\uFEFFa;b\r\n"uno; ""dos""";"x\ny"\r\n\r\n')).toEqual([["a", "b"], ['uno; "dos"', "x\ny"]]);
    expect(() => leerCsv('a,b\n"sin cerrar,1')).toThrow();
  });
  it("no deja fórmulas ejecutables y conserva los números", () => {
    expect(celdaCsv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(celdaCsv(-5)).toBe("-5");
    expect(leerCsv(aCsv([["a, b", 'c "d"']]))).toEqual([["a, b", 'c "d"']]);
  });

  const ctx = (existentes: [string, Existente][] = [], skus: [string, string][] = []) => ({ categorias: [{ id: A, name: "Cables" }], almacenes: [{ id: B, name: "La Vega" }], existentes: new Map(existentes), skus: new Map(skus) });
  const cab = "producto,categoria,variante,sku,precio,escala1_desde,escala1_precio,existencia_la_vega";
  it("agrupa variantes, arma escalas y pide existencia inicial", () => {
    const r = revisarImportacion(`${cab}\nCable Fuerte,cables,1 m,C-1,250.00,6,180,10\nCable fuerte,Cables,2 m,C-2,"1,300.00",,,0`, ctx());
    expect(r.errores).toEqual([]);
    expect(r.productos).toHaveLength(1);
    expect(r.productos[0]).toMatchObject({ slug: "cable-fuerte", nuevo: true, variantes: 2, existencias: [{ sku: "C-1", almacen: B, cantidad: 10 }], datos: { activo: false, variantes: [{ precio: 25000, escalas: [{ desde: 6, precio: 18000 }] }, { precio: 130000 }] } });
  });
  it("dice la línea exacta de cada error", () => {
    const lineas = (t: string, c = ctx()) => revisarImportacion(t, c).errores.map((e) => e.linea);
    expect(lineas("producto,sku\nx,1")).toEqual([1]);
    expect(lineas(`${cab}\nUno,Cables,a,S-1,100,,,\nUno,Cables,b,S-2,gratis,,,\nDos,Otra,a,S-3,100,,,\nTres,Cables,a,S-1,100,,,`)).toEqual([3, 4, 5]);
    expect(lineas(`${cab}\nUno,Cables,a,S-1,100,6,120,`)).toEqual([2]); // la escala cuesta más
    expect(lineas(`${cab}\nUno,Cables,a,AJENO,100,,,`, ctx([], [["AJENO", B]]))).toEqual([2]);
  });
  it("al actualizar conserva lo vacío y no suma existencia otra vez", () => {
    const previo: Existente = { id: B, slug: "uno", tipo: "simple", categoria: A, marca: "Marca", descripcion: "Texto", garantia: "30 días", itbis: 18, destacado: true, activo: true, minimo: 6, porCaja: null,
      variantes: [{ id: A, sku: "S-1", codigo: "", nombre: "a", precio: "100.00", oferta: "", ofertaDesde: "", ofertaHasta: "", costo: "40.00", peso: 50, activa: true, escalas: [{ desde: 6, precio: "80.00" }] }] };
    const r = revisarImportacion(`${cab}\nUno,Cables,,S-1,120,,,99`, ctx([["uno", previo]], [["S-1", B]]));
    expect(r.errores).toEqual([]);
    expect(r.productos[0]).toMatchObject({ nuevo: false, existencias: [], datos: { activo: true, destacado: true, minimo: 6, variantes: [{ precio: 12000, costo: 4000, escalas: [{ desde: 6, precio: 8000 }] }] } });
    expect(aFilaProducto(r.productos[0].datos, "uno").variants[0].tiers).toEqual([{ min: 6, max: null, price_cents: 8000 }]);
  });
  it("la plantilla no repite columnas y los nombres se normalizan", () => {
    expect(new Set(COLUMNAS).size).toBe(COLUMNAS.length);
    expect(aSlug("Cargador Rápido 20 W, ñame")).toBe("cargador-rapido-20-w-name");
  });
});

it("el aviso de WhatsApp lleva el mensaje escrito, el rastreo y nada de la dirección", () => {
  const m = mensajeAviso("despacho", { numero: "SD-1024", nombre: "Ana Pérez", telefono: "8295551234", total: "RD$\u00a0450.00" });
  expect(m).toMatch(/^Hola, Ana\. Tu pedido SD-1024 va en camino\..*\/rastreo\?pedido=SD-1024$/);
  expect(enlaceWhatsapp("8295551234", m)).toBe(`https://wa.me/18295551234?text=${encodeURIComponent(m)}`);
});
