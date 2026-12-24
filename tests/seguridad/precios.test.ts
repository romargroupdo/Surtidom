/** Lo que cobra el servidor, por la misma API que usa el navegador. */
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { precioUnitario, type PreciosMayor } from "@/lib/precios";
import type { Database } from "@/lib/supabase/types";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
type Db = SupabaseClient<Database>;
const nuevo = (clave: string): Db => createClient<Database>(URL_API, clave, { auth: { persistSession: false, autoRefreshToken: false } });
const publica = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const servidor = nuevo(process.env.SUPABASE_SECRET_KEY!);
const visitante = nuevo(publica);
const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });

const marca = `zq${randomUUID().slice(0, 6)}`;
const usuarios: Record<string, { id: string; db: Db }> = {};
const productos: string[] = [];
const v: Record<string, string> = {}; // variantes por nombre
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const ESCALAS = [[6, 23, 15000], [24, 99, 13500], [100, null, 12000]] as const;

type Extra = { oferta?: number; ofertaFin?: string; caja?: number; activo?: boolean; escalas?: boolean; precio?: number; tipo?: "combo"; variantes?: string[] };
async function producto(nombre: string, e: Extra = {}) {
  const seller = ok(await servidor.from("sellers").select("id").limit(1).single()).id;
  const cat = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
  const { id } = ok(await servidor.from("products").insert({ seller_id: seller, category_id: cat, name: `${marca} ${nombre}`, slug: `${marca}-${nombre}`, is_active: e.activo ?? true, type: e.tipo ?? "simple" }).select("id").single());
  productos.push(id);
  for (const n of e.variantes ?? [nombre]) {
    v[n] = ok(await servidor.from("product_variants").insert({ product_id: id, sku: `${marca}-${n}`, name: n, price_cents: e.precio ?? 20000, offer_cents: e.oferta ?? null, offer_ends_at: e.ofertaFin ?? null }).select("id").single()).id;
    if (e.escalas !== false) ok(await servidor.from("price_tiers").insert(ESCALAS.map(([a, b, p]) => ({ variant_id: v[n], min_quantity: a, max_quantity: b, price_cents: p }))).select());
  }
  if (e.escalas !== false) ok(await servidor.from("wholesale_rules").insert({ product_id: id, min_quantity: e.caja ?? 6, sale_unit: e.caja ? "caja" : "unidad", units_per_box: e.caja ?? null }).select());
  return id;
}
type Cotizacion = { lines: { variant_id: string; quantity: number; unit_cents: number; rule: string; total_cents: number }[]; subtotal_cents: number; price_kind: string; missing_for_wholesale_cents: number };
const cotizar = async (db: Db, ...items: [string, number][]) =>
  ok(await db.rpc("quote_cart", { p_items: items.map(([n, quantity]) => ({ variant_id: v[n], quantity })) })) as unknown as Cotizacion;
/** "relleno" cuesta RD$ 5,000 y no tiene escalas: asegura el pedido mínimo al por mayor. */
const unidad = async (db: Db, nombre: string, cantidad: number) => {
  const l = (await cotizar(db, [nombre, cantidad], ["relleno", 1])).lines.find((x) => x.variant_id === v[nombre])!;
  return [l.unit_cents, l.rule];
};

beforeAll(async () => {
  await pg.connect();
  await Promise.all(["persona", "pendiente", "negocio", "especial"].map(async (n) => {
    const db = nuevo(publica);
    const r = await db.auth.signUp({ email: `${n}-${marca}@prueba.test`, password: randomUUID() });
    if (r.error) throw r.error;
    usuarios[n] = { id: r.data.user!.id, db };
  }));
  const negocio = (n: string, status: "pendiente" | "aprobado") => ({ user_id: usuarios[n].id, name: n, tax_id: "131000001", phone: "8095550000", address: "Calle Prueba 1", business_type: "Otro", status });
  const filas = ok(await servidor.from("businesses").insert([negocio("pendiente", "pendiente"), negocio("negocio", "aprobado"), negocio("especial", "aprobado")]).select("id, user_id"));
  await producto("normal");
  await producto("relleno", { precio: 500000, escalas: false });
  await producto("oferta", { oferta: 14000 });
  await producto("vencida", { oferta: 14000, ofertaFin: "2020-01-01T00:00:00Z" });
  await producto("caja", { caja: 12 });
  await producto("oculto", { activo: false });
  await producto("colores", { variantes: ["negro", "blanco"] });
  await producto("audifonos-inalambricos", { escalas: false, precio: 77700 });
  await producto("combo", { tipo: "combo", escalas: false });
  ok(await servidor.from("business_prices").insert({ business_id: filas.find((f) => f.user_id === usuarios.especial.id)!.id, variant_id: v.normal, price_cents: 11000 }).select());

  const alm = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  ok(await servidor.from("inventory_levels").insert([
    { warehouse_id: alm, variant_id: v.normal, on_hand: 100, reserved: 0 }, { warehouse_id: alm, variant_id: v.oferta, on_hand: 9, reserved: 6 },
    { warehouse_id: alm, variant_id: v.caja, on_hand: 5, reserved: 5 },
  ]).select());
  ok(await servidor.from("bundle_items").insert([{ bundle_variant_id: v.combo, component_variant_id: v.normal, quantity: 1 }, { bundle_variant_id: v.combo, component_variant_id: v.oferta, quantity: 2 }]).select());
});
afterAll(async () => {
  await pg.query("delete from public.bundle_items where bundle_variant_id = any($1)", [Object.values(v)]);
  await pg.query("delete from public.inventory_levels where variant_id = any($1)", [Object.values(v)]);
  await pg.query("delete from public.products where id = any($1)", [productos]);
  await pg.query("delete from auth.users where id = any($1)", [Object.values(usuarios).map((u) => u.id)]);
  await pg.end();
});

describe("precio que cobra el servidor", () => {
  const limites = [[5, 20000, "detalle"], [6, 15000, "escala"], [23, 15000, "escala"], [24, 13500, "escala"], [99, 13500, "escala"], [100, 12000, "escala"]] as const;
  it.each(limites)("negocio aprobado, %i unidades: %i (%s)", async (n, precio, regla) => {
    expect(await unidad(usuarios.negocio.db, "normal", n)).toEqual([precio, regla]);
  });
  it.each(limites)("visitante, persona y negocio pendiente, %i unidades: detalle", async (n) => {
    for (const db of [visitante, usuarios.persona.db, usuarios.pendiente.db]) expect(await unidad(db, "normal", n)).toEqual([20000, "detalle"]);
  });
  it("aplica precio especial, oferta, oferta vencida y cajas", async () => {
    const { negocio, especial } = usuarios;
    expect(await unidad(especial.db, "normal", 6)).toEqual([11000, "especial"]);
    expect(await unidad(especial.db, "normal", 5)).toEqual([20000, "detalle"]);
    expect(await unidad(visitante, "oferta", 1)).toEqual([14000, "oferta"]);
    expect(await unidad(negocio.db, "oferta", 6)).toEqual([14000, "oferta"]);
    expect(await unidad(negocio.db, "oferta", 24)).toEqual([13500, "escala"]);
    expect(await unidad(visitante, "vencida", 1)).toEqual([20000, "detalle"]);
    expect(await unidad(negocio.db, "caja", 13)).toEqual([20000, "detalle"]);
    expect(await unidad(negocio.db, "caja", 24)).toEqual([13500, "escala"]);
  });
  it("suma variantes del mismo producto y une líneas repetidas", async () => {
    const r = await cotizar(usuarios.negocio.db, ["negro", 3], ["blanco", 2], ["blanco", 1], ["relleno", 1]);
    expect(r.lines).toHaveLength(3);
    expect(r.lines.filter((l) => l.variant_id !== v.relleno).map((l) => [l.quantity, l.unit_cents])).toEqual([[3, 15000], [3, 15000]]);
    expect(r).toMatchObject({ subtotal_cents: 590000, price_kind: "mayor" });
  });
  it("si no llega al pedido mínimo, todo va al detalle y dice cuánto falta", async () => {
    const minimo = Number(ok(await servidor.from("store_settings").select("value").eq("key", "minimo_mayor_centavos").single()).value);
    const r = await cotizar(usuarios.negocio.db, ["normal", 6]);
    expect(r).toMatchObject({ price_kind: "detalle", subtotal_cents: 120000, missing_for_wholesale_cents: minimo - 90000 });
    expect((await cotizar(usuarios.persona.db, ["normal", 6])).missing_for_wholesale_cents).toBe(0);
  });
  it("ignora precios enviados por el navegador y rechaza cantidades inválidas", async () => {
    const trampa = [{ variant_id: v.normal, quantity: 1, unit_cents: 1, price_cents: 1, business_id: randomUUID() }];
    expect((ok(await visitante.rpc("quote_cart", { p_items: trampa })) as unknown as Cotizacion).subtotal_cents).toBe(20000);
    for (const quantity of [0, -5, 1.5, "1e3", 100000, null]) {
      expect((await visitante.rpc("quote_cart", { p_items: [{ variant_id: v.normal, quantity }] })).error?.code, String(quantity)).toBe("22023");
    }
    expect((await visitante.rpc("quote_cart", { p_items: [] })).error?.code).toBe("22023");
    expect((await cotizar(visitante, ["oculto", 1])).lines).toEqual([]);
  });
  it("SQL y TypeScript dan el mismo precio", async () => {
    const mayor = (o: Partial<PreciosMayor> = {}): PreciosMayor => ({ minimo: 6, porCaja: null, especial: null, escalas: ESCALAS.map(([desde, hasta, precio]) => ({ desde, hasta, precio })), ...o });
    const casos = [
      ["normal", usuarios.negocio.db, 20000, mayor()], ["normal", usuarios.especial.db, 20000, mayor({ especial: 11000 })],
      ["oferta", usuarios.negocio.db, 14000, mayor()], ["caja", usuarios.negocio.db, 20000, mayor({ minimo: 12, porCaja: 12 })],
      ["oferta", visitante, 14000, null],
    ] as const;
    await Promise.all(casos.flatMap(([n, db, vigente, m]) => [1, 5, 6, 11, 12, 13, 23, 24, 36, 99, 100, 120].map(async (cantidad) => {
      const { precio, regla } = precioUnitario({ detalle: 20000, vigente, cantidad, mayor: m });
      expect(await unidad(db, n, cantidad), `${n} x ${cantidad}`).toEqual([precio, regla]);
    })));
  });
});

describe("catálogo público", () => {
  const buscar = async (a: Database["public"]["Functions"]["buscar_productos"]["Args"]) =>
    ok(await visitante.rpc("buscar_productos", a)).map((p) => p.name!.replace(`${marca} `, ""));
  it.each(["AUDÍFONOS inalámbricos", "audifono inalanbrico", "audfonos inalambricos", `${marca}-audifonos-inalambricos`])("'%s' encuentra los audífonos", async (q) => {
    expect(await buscar({ p_texto: q, p_limite: 60 })).toContain("audifonos-inalambricos");
  });
  it("no muestra lo que no coincide ni lo oculto", async () => {
    expect(await buscar({ p_texto: "refrigerador" })).toEqual([]);
    expect(await buscar({ p_texto: marca, p_limite: 60 })).not.toContain("oculto");
    expect(ok(await visitante.rpc("variantes_publicas", { p_product: productos[5] }))).toEqual([]);
  });
  it("filtra por precio vigente, oferta y disponibilidad", async () => {
    expect(await buscar({ p_texto: marca, p_min: 77700, p_max: 77700 })).toEqual(["audifonos-inalambricos"]);
    expect(await buscar({ p_texto: marca, p_solo: "ofertas" })).toEqual(["oferta"]);
    expect((await buscar({ p_texto: marca, p_disponibles: true })).sort()).toEqual(["combo", "normal", "oferta"]);
    expect((await buscar({ p_texto: marca, p_orden: "precio_asc" }))[0]).toBe("oferta");
    expect(await buscar({ p_texto: marca, p_orden: "vendidos" })).toEqual([]); // sin ventas no hay "más vendidos"
  });
  it("da un estado de existencia, no la cantidad; el combo depende de sus piezas", async () => {
    const estado = async (i: number) => ok(await visitante.rpc("variantes_publicas", { p_product: productos[i] }))[0];
    expect((await estado(0)).stock).toBe("disponible");
    expect((await estado(2)).stock).toBe("pocas"); // 9 - 6 reservadas
    expect((await estado(4)).stock).toBe("agotado"); // todo reservado
    expect((await estado(8)).stock).toBe("pocas"); // 3 piezas / 2 por combo
    expect(Object.keys(await estado(0)).sort()).toEqual(["id", "name", "price_cents", "retail_cents", "sku", "stock"]);
  });
  it("solo un negocio aprobado obtiene 'al mayor desde'; borrar ejemplos es del servidor", async () => {
    const a = { p_productos: [productos[0]] };
    expect(ok(await usuarios.negocio.db.rpc("precios_mayor_desde", a))).toEqual([{ product_id: productos[0], desde_cents: 12000 }]);
    for (const n of ["persona", "pendiente"]) expect(ok(await usuarios[n].db.rpc("precios_mayor_desde", a)), n).toEqual([]);
    expect((await visitante.rpc("precios_mayor_desde", a)).error?.code).toBe("42501");
    for (const db of [visitante, usuarios.negocio.db]) expect((await db.rpc("borrar_ejemplos")).error?.code).toBe("42501");
  });
});
