/** Dinero, existencia y permisos al comprar. Llama las mismas funciones que usa el servidor de la tienda. */
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, Json } from "@/lib/supabase/types";
import { registrarse } from "./cuenta";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
type Db = SupabaseClient<Database>;
const nuevo = (clave: string): Db => createClient<Database>(URL_API, clave, { auth: { persistSession: false, autoRefreshToken: false } });
const publica = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const servidor = nuevo(process.env.SUPABASE_SECRET_KEY!);
const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};

const marca = `co${randomUUID().slice(0, 6)}`;
const CON_ZONA = "DO060101", SIN_ZONA = "DO060401";
const u: Record<string, { id: string; db: Db }> = {};
const v: Record<string, string> = {};
const productos: string[] = [], pedidos: string[] = [], zonas: string[] = [], cupones: string[] = [];
let sd = "", lv = "", negocioId = "";

async function variante(nombre: string, e: { precio?: number; peso?: number; sd?: number; lv?: number; combo?: [string, number][]; tasa?: number; costo?: number } = {}) {
  const seller = ok(await servidor.from("sellers").select("id").limit(1).single()).id;
  const cat = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
  const p = ok(await servidor.from("products").insert({ seller_id: seller, category_id: cat, name: `${marca} ${nombre}`, slug: `${marca}-${nombre.toLowerCase()}`, is_active: true, type: e.combo ? "combo" : "simple", ...(e.tasa !== undefined && { itbis_rate: e.tasa }) }).select("id").single()).id;
  productos.push(p);
  v[nombre] = ok(await servidor.from("product_variants").insert({ product_id: p, sku: `${marca}-${nombre}`, name: "Única", price_cents: e.precio ?? 10000, weight_grams: e.peso ?? 0 }).select("id").single()).id;
  if (e.costo) ok(await servidor.from("variant_costs").insert({ variant_id: v[nombre], cost_cents: e.costo }).select());
  if (e.combo) ok(await servidor.from("bundle_items").insert(e.combo.map(([c, quantity]) => ({ bundle_variant_id: v[nombre], component_variant_id: v[c], quantity }))).select());
  else ok(await servidor.from("inventory_levels").insert([{ warehouse_id: sd, variant_id: v[nombre], on_hand: e.sd ?? 0, reserved: 0 }, { warehouse_id: lv, variant_id: v[nombre], on_hand: e.lv ?? 0, reserved: 0 }]).select());
}
const zona = async (d: Partial<Database["public"]["Tables"]["shipping_zones"]["Insert"]>, municipality_code: string, sector: string | null = null) => {
  const { id } = ok(await servidor.from("shipping_zones").insert({ name: `${marca}-${zonas.length}`, cost_cents: 20000, min_days: 1, max_days: 2, method: "motorista", preferred_warehouse_id: lv, allows_cod: true, ...d }).select("id").single());
  zonas.push(id);
  ok(await servidor.from("shipping_zone_areas").insert({ zone_id: id, municipality_code, sector }).select());
};
const cupon = async (code: string, d: Partial<Database["public"]["Tables"]["coupons"]["Insert"]>) =>
  cupones.push(ok(await servidor.from("coupons").insert({ code: `${marca}${code}`.toUpperCase(), type: "porcentaje", value: 10, ...d }).select("id").single()).id);

type Cotizacion = {
  lines: { variant_id: string; total_cents: number; itbis_cents: number }[]; subtotal_cents: number; discount_cents: number; shipping_cents: number;
  weight_extra_cents: number; itbis_cents: number; total_cents: number; cod_error: string | null; price_kind: string;
  zone: { cost_cents: number; is_free: boolean } | null; coupon: { error: string | null } | null; shortages: { variant_id: string; available: number }[];
};
type Item = [string, number];
type Opcion = { user?: string | null; municipality?: string; sector?: string; coupon?: string; phone?: string };
const items = (l: Item[]) => l.map(([n, quantity]) => ({ variant_id: v[n], quantity }));
const cotizar = async (l: Item[], o: Opcion = {}) =>
  ok(await servidor.rpc("checkout_quote", {
    p_user: o.user ?? undefined, p_items: items(l), p_municipality: o.municipality ?? CON_ZONA, p_sector: o.sector ?? "Centro",
    p_coupon: o.coupon && `${marca}${o.coupon}`, p_phone: o.phone ?? "8095550001",
  })) as unknown as Cotizacion;

async function comprar(l: Item[], o: Opcion & { method?: string; extra?: Record<string, Json>; total?: number } = {}) {
  const total = o.total ?? (await cotizar(l, o)).total_cents;
  const r = await servidor.rpc("create_order", {
    p: {
      key: randomUUID(), user_id: o.user ?? null, guest_token_hash: o.user ? null : "hash", items: items(l), name: "Ana", phone: o.phone ?? "8095550001",
      municipality: o.municipality ?? CON_ZONA, sector: o.sector ?? "Centro", street: "Calle 1", house_number: "1", reference: "Frente al parque",
      method: o.method ?? "transferencia", coupon: o.coupon ? `${marca}${o.coupon}` : null, expected_total: total, ...o.extra,
    },
  });
  const d = r.data as { id: string; number: string; created: boolean } | null;
  if (d) pedidos.push(d.id);
  return d ?? { error: r.error!.message };
}
const comprarBien = async (...a: Parameters<typeof comprar>) => {
  const r = await comprar(...a);
  if ("error" in r) throw new Error(r.error);
  return r;
};
const nivel = async (n: string) =>
  (await pg.query("select w.is_primary p, i.on_hand, i.reserved from inventory_levels i join warehouses w on w.id = i.warehouse_id where variant_id = $1 order by p desc", [v[n]])).rows.map((x) => [x.on_hand, x.reserved]);

beforeAll(async () => {
  await pg.connect();
  const alm = ok(await servidor.from("warehouses").select("id, is_primary"));
  sd = alm.find((a) => a.is_primary)!.id;
  lv = alm.find((a) => !a.is_primary)!.id;
  await Promise.all(["persona", "otra", "negocio", "bloqueada"].map(async (n) => {
    const db = nuevo(publica);
    u[n] = { id: await registrarse(db, servidor, `${n}-${marca}@prueba.test`), db };
  }));
  negocioId = ok(await servidor.from("businesses").insert({ user_id: u.negocio.id, name: "Negocio", tax_id: "131000001", phone: "8095550000", address: "Calle Prueba 1", business_type: "Otro", status: "aprobado" }).select("id").single()).id;
  ok(await servidor.from("profiles").update({ cod_blocked: true, phone: "8295550009" }).eq("id", u.bloqueada.id).select());

  await variante("ambos", { sd: 50, lv: 50, costo: 4000, peso: 1000 });
  await variante("soloSd", { sd: 10 });
  await variante("repartido", { sd: 3, lv: 3 });
  await variante("ultima", { lv: 1 });
  await variante("cruceA", { lv: 100 });
  await variante("cruceB", { lv: 100 });
  await variante("impar", { sd: 50, lv: 50, precio: 3333 });
  await variante("exento", { sd: 50, lv: 50, precio: 6667, tasa: 0 });
  await variante("pieza", { sd: 5, lv: 0, costo: 1000 });
  await variante("combo", { combo: [["pieza", 2]], precio: 30000 });
  await variante("caro", { sd: 50, lv: 50, precio: 600000 });
  await variante("mayor", { lv: 5000, precio: 20000 });
  const pm = productos.at(-1)!;
  ok(await servidor.from("wholesale_rules").insert({ product_id: pm, min_quantity: 6 }).select());
  ok(await servidor.from("price_tiers").insert({ variant_id: v.mayor, min_quantity: 6, price_cents: 15000 }).select());

  await zona({ free_from_cents: 100000, included_weight_grams: 5000, extra_kg_cents: 4000 }, CON_ZONA);
  await zona({ cost_cents: 35000, allows_cod: false }, CON_ZONA, "Los Jardínes");
  await cupon("DIEZ", {});
  await cupon("UNO", { type: "monto", value: 1000, max_uses: 1 });
  await cupon("ENVIO", { type: "envio_gratis", value: 0, max_uses_per_customer: 99 });
  await cupon("VENCIDO", { starts_at: "2020-01-01T00:00:00Z", ends_at: "2020-02-01T00:00:00Z" });
  await cupon("MINIMO", { min_subtotal_cents: 90000 });
});
afterAll(async () => {
  const vs = Object.values(v), us = Object.values(u).map((x) => x.id);
  await pg.query("delete from stock_transfers where order_id = any($1)", [pedidos]);
  await pg.query("delete from inventory_movements where variant_id = any($1)", [vs]);
  await pg.query("delete from orders where id = any($1)", [pedidos]);
  await pg.query("delete from coupons where id = any($1)", [cupones]);
  await pg.query("delete from shipping_zones where id = any($1)", [zonas]);
  await pg.query("delete from bundle_items where bundle_variant_id = any($1)", [vs]);
  await pg.query("delete from inventory_levels where variant_id = any($1)", [vs]);
  await pg.query("delete from products where id = any($1)", [productos]);
  await pg.query("delete from auth.users where id = any($1)", [us]);
  await pg.end();
});

describe("cotización", () => {
  it("el envío depende de la zona, y el sector con tarifa propia gana", async () => {
    expect(await cotizar([["ambos", 1]])).toMatchObject({ subtotal_cents: 10000, shipping_cents: 20000, total_cents: 30000 });
    expect(await cotizar([["ambos", 1]], { sector: " los jardines " })).toMatchObject({ shipping_cents: 35000, total_cents: 45000 });
    expect((await cotizar([["ambos", 1]], { municipality: SIN_ZONA })).zone).toBeNull();
  });
  it("envío gratis al llegar al monto; el recargo por peso se cobra aparte", async () => {
    expect(await cotizar([["impar", 30]])).toMatchObject({ subtotal_cents: 99990, shipping_cents: 20000 });
    expect(await cotizar([["impar", 31]])).toMatchObject({ shipping_cents: 0, zone: { is_free: true } });
    expect(await cotizar([["ambos", 5]])).toMatchObject({ weight_extra_cents: 0 });
    expect(await cotizar([["ambos", 7]])).toMatchObject({ weight_extra_cents: 8000, shipping_cents: 28000 });
    expect(await cotizar([["ambos", 10]])).toMatchObject({ weight_extra_cents: 20000, shipping_cents: 20000 });
  });
  it("reparte el descuento sin perder centavos y calcula el ITBIS sobre lo que se paga", async () => {
    const q = await cotizar([["impar", 1], ["exento", 1]], { coupon: "diez" });
    expect(q).toMatchObject({ subtotal_cents: 10000, discount_cents: 1000, total_cents: 29000 });
    // 3333 menos su parte (333) = 3000 -> 3000 - 3000/1.18
    expect(q.itbis_cents).toBe(458);
    expect(q.lines.find((l) => l.variant_id === v.exento)!.itbis_cents).toBe(0);
  });
  it("cupones: vencido, mínimo, inexistente y al por mayor", async () => {
    const error = async (l: Item[], coupon: string, user?: string) => (await cotizar(l, { coupon, user })).coupon!.error;
    expect(await error([["ambos", 1]], "VENCIDO")).toBe("no_existe");
    expect(await error([["ambos", 1]], "NADA")).toBe("no_existe");
    expect(await error([["ambos", 1]], "MINIMO")).toBe("minimo");
    expect(await error([["mayor", 30]], "DIEZ", u.negocio.id)).toBe("mayor");
    expect(await cotizar([["mayor", 30]], { user: u.negocio.id })).toMatchObject({ price_kind: "mayor", subtotal_cents: 450000 });
    expect(await cotizar([["ambos", 1]], { coupon: "ENVIO" })).toMatchObject({ discount_cents: 0, shipping_cents: 0 });
  });
  it("pago al recibir: zona, monto máximo y cliente bloqueado", async () => {
    const cod = async (l: Item[], o: Opcion = {}) => (await cotizar(l, o)).cod_error;
    expect(await cod([["ambos", 1]])).toBeNull();
    expect(await cod([["ambos", 1]], { sector: "Los Jardines" })).toBe("zona");
    expect(await cod([["caro", 1]])).toBe("monto");
    expect(await cod([["ambos", 1]], { user: u.bloqueada.id })).toBe("cuenta");
    expect(await cod([["ambos", 1]], { phone: "8295550009" })).toBe("cuenta"); // el mismo teléfono como invitado
  });
  it("dice cuánto alcanza contando las piezas que comparten los combos", async () => {
    expect((await cotizar([["combo", 2]])).shortages).toEqual([]);
    expect((await cotizar([["combo", 3]])).shortages).toEqual([{ variant_id: v.combo, available: 2 }]);
    const juntos = (await cotizar([["combo", 2], ["pieza", 2]])).shortages;
    expect(new Map(juntos.map((s) => [s.variant_id, s.available]))).toEqual(new Map([[v.combo, 1], [v.pieza, 1]]));
  });
});

describe("crear pedido", () => {
  it("guarda copia fija de nombre, precio, ITBIS y costo", async () => {
    const { id } = await comprarBien([["ambos", 2], ["combo", 1]], { user: u.persona.id, extra: { fiscal_requested: "credito_fiscal", fiscal_tax_id: "131000001", fiscal_name: "Negocio SRL" } });
    await servidor.from("product_variants").update({ price_cents: 99900 }).eq("id", v.ambos);
    await servidor.from("variant_costs").update({ cost_cents: 1 }).eq("variant_id", v.ambos);
    const o = ok(await servidor.from("orders").select("*, order_items(*, order_item_costs(*)), payments(*), fiscal_documents(status)").eq("id", id).single());
    await servidor.from("product_variants").update({ price_cents: 10000 }).eq("id", v.ambos);
    expect(o).toMatchObject({ status: "pago_pendiente", subtotal_cents: 50000, shipping_cents: 20000, total_cents: 70000, eta_min_days: 1, eta_max_days: 2 });
    expect(o.order_items.find((i) => i.variant_id === v.ambos)).toMatchObject({ product_name: `${marca} ambos`, unit_price_cents: 10000, line_total_cents: 20000, itbis_cents: 3051, order_item_costs: { unit_cost_cents: 4000 } });
    expect(o.order_items.find((i) => i.variant_id === v.combo)).toMatchObject({ order_item_costs: { unit_cost_cents: 2000 } });
    expect(o.payments).toMatchObject([{ method_code: "transferencia", amount_cents: 70000, status: "pendiente" }]);
    expect(o.fiscal_documents).toEqual([{ status: "no_emitido" }]);
    expect((Date.parse(o.payment_due_at!) - Date.now()) / 3600_000).toBeCloseTo(24, 0);
    const autor = ok(await servidor.from("order_status_history").select("changed_by").eq("order_id", id).single());
    expect(autor.changed_by).toBe(u.persona.id);
  });
  it("alterar precio o total no cambia lo cobrado", async () => {
    expect(await comprar([["ambos", 1]], { total: 1 })).toEqual({ error: "total_cambio" });
    const { id } = await comprarBien([["ambos", 1]], { extra: { total_cents: 1, subtotal_cents: 1, discount_cents: 9999, items: [{ variant_id: v.ambos, quantity: 1, unit_cents: 1 }] } });
    expect(ok(await servidor.from("orders").select("total_cents").eq("id", id).single()).total_cents).toBe(30000);
  });
  it("dos compras simultáneas de la última unidad: solo una se confirma", async () => {
    const total = (await cotizar([["ultima", 1]])).total_cents;
    const r = await Promise.all(Array.from({ length: 6 }, () => comprar([["ultima", 1]], { total })));
    expect(r.filter((x) => !("error" in x))).toHaveLength(1);
    expect(r.filter((x) => "error" in x).every((x) => "error" in x && x.error === "sin_existencia")).toBe(true);
    expect(await nivel("ultima")).toEqual([[0, 0], [1, 1]]);
  });
  it("compras cruzadas de los mismos artículos no se traban", async () => {
    const totales = await Promise.all([cotizar([["cruceA", 1], ["cruceB", 1]])]);
    const r = await Promise.all(Array.from({ length: 12 }, (_, i) => comprar(i % 2 ? [["cruceA", 1], ["cruceB", 1]] : [["cruceB", 1], ["cruceA", 1]], { total: totales[0].total_cents })));
    expect(r.filter((x) => "error" in x)).toEqual([]);
    expect(await nivel("cruceA")).toEqual([[0, 0], [100, 12]]);
  });
  it("dos toques al botón crean un solo pedido; otra compra con la misma clave se rechaza", async () => {
    const extra = { key: randomUUID() };
    const [a, b] = await Promise.all([comprarBien([["cruceA", 1]], { extra }), comprarBien([["cruceA", 1]], { extra })]);
    expect(a.id).toBe(b.id);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    expect((await comprarBien([["cruceA", 1]], { extra: { ...extra, items: [] } })).id).toBe(a.id); // respuesta perdida y carrito ya vacío
    expect(await comprar([["cruceA", 2]], { extra })).toEqual({ error: "clave_usada" });
    expect(await comprar([["cruceA", 1]], { extra, user: u.otra.id })).toEqual({ error: "clave_usada" });
  });
  it("elige almacén: preferido, luego el que tenga todo, luego principal con traslado", async () => {
    const almacen = async (l: Item[]) => {
      const { id } = await comprarBien(l);
      const o = ok(await servidor.from("orders").select("warehouse_id, needs_transfer, stock_transfers(from_warehouse_id, to_warehouse_id, status, stock_transfer_items(quantity))").eq("id", id).single());
      return { id, ...o };
    };
    expect(await almacen([["impar", 1]])).toMatchObject({ warehouse_id: lv, needs_transfer: false, stock_transfers: [] });
    expect(await almacen([["impar", 1], ["soloSd", 1]])).toMatchObject({ warehouse_id: sd, needs_transfer: false });
    const t = await almacen([["repartido", 5]]);
    expect(t).toMatchObject({ warehouse_id: sd, needs_transfer: true, stock_transfers: [{ from_warehouse_id: lv, to_warehouse_id: sd, status: "pendiente", stock_transfer_items: [{ quantity: 2 }] }] });
    expect(await nivel("repartido")).toEqual([[3, 3], [3, 2]]);
    ok(await servidor.rpc("cancel_order", { p_order: t.id }).then((r) => ({ data: true, error: r.error })));
    expect(await nivel("repartido")).toEqual([[3, 0], [3, 0]]);
    expect(ok(await servidor.from("stock_transfers").select("status").eq("order_id", t.id))).toEqual([{ status: "cancelado" }]);
  });
  it("no deja continuar sin cobertura, sin método permitido, con cupón inválido o artículo oculto", async () => {
    expect(await comprar([["ambos", 1]], { municipality: SIN_ZONA })).toEqual({ error: "sin_cobertura" });
    expect(await comprar([["ambos", 1]], { sector: "Los Jardines", method: "contra_entrega" })).toEqual({ error: "metodo_no_disponible" });
    expect(await comprar([["ambos", 1]], { method: "tarjeta" })).toEqual({ error: "metodo_no_disponible" });
    expect(await comprar([["ambos", 1]], { coupon: "VENCIDO" })).toEqual({ error: "cupon_no_valido" });
    await servidor.from("product_variants").update({ is_active: false }).eq("id", v.exento);
    expect(await comprar([["ambos", 1], ["exento", 1]])).toEqual({ error: "articulo_no_disponible" });
    await servidor.from("product_variants").update({ is_active: true }).eq("id", v.exento);
  });
  it("un cupón de un solo uso no se usa dos veces a la vez, y vuelve al cancelar", async () => {
    const l: Item[] = [["cruceB", 1]];
    const total = (await cotizar(l, { coupon: "UNO" })).total_cents;
    const r = await Promise.all([1, 2, 3].map((n) => comprar(l, { coupon: "UNO", total, phone: `809555000${n}` })));
    expect(r.filter((x) => "error" in x)).toEqual([{ error: "cupon_no_valido" }, { error: "cupon_no_valido" }]);
    const bueno = r.find((x) => !("error" in x)) as { id: string };
    await servidor.rpc("cancel_order", { p_order: bueno.id });
    expect((await cotizar(l, { coupon: "UNO" })).coupon!.error).toBeNull();
  });
  it("vacía el carrito guardado de quien compró", async () => {
    const c = ok(await servidor.from("carts").insert({ user_id: u.otra.id }).select("id").single()).id;
    ok(await servidor.from("cart_items").insert({ cart_id: c, variant_id: v.ambos, quantity: 1 }).select());
    await comprarBien([["ambos", 1]], { user: u.otra.id });
    expect(ok(await servidor.from("cart_items").select("*").eq("cart_id", c))).toEqual([]);
  });
  it("un negocio aprobado queda con su precio y su negocio en el pedido", async () => {
    const { id } = await comprarBien([["mayor", 30]], { user: u.negocio.id });
    expect(ok(await servidor.from("orders").select("price_kind, business_id, subtotal_cents").eq("id", id).single())).toEqual({ price_kind: "mayor", business_id: negocioId, subtotal_cents: 450000 });
  });
});

describe("existencia y pagos después de comprar", () => {
  it("cancelar devuelve lo reservado; despachar lo descuenta una sola vez", async () => {
    const antes = await nivel("soloSd");
    const a = await comprarBien([["soloSd", 2]]);
    expect(await nivel("soloSd")).toEqual([[antes[0][0], antes[0][1] + 2], [0, 0]]);
    await servidor.rpc("cancel_order", { p_order: a.id });
    expect(await nivel("soloSd")).toEqual(antes);
    expect((await servidor.rpc("cancel_order", { p_order: a.id })).error?.message).toBe("no_se_puede_cancelar");

    const b = await comprarBien([["soloSd", 2]], { method: "contra_entrega" });
    for (const status of ["confirmado", "preparando", "despachado", "en_camino"] as const) ok(await servidor.from("orders").update({ status }).eq("id", b.id).select());
    expect(await nivel("soloSd")).toEqual([[antes[0][0] - 2, antes[0][1]], [0, 0]]);
    expect(ok(await servidor.from("inventory_movements").select("type, quantity").eq("order_id", b.id))).toEqual([{ type: "despacho", quantity: -2 }]);
  });
  it("vence la transferencia sin comprobante, pero respeta la que está en revisión", async () => {
    const [a, b] = [await comprarBien([["cruceA", 1]]), await comprarBien([["cruceA", 1]])];
    const subir = (id: string, ruta = `${id}/x.jpg`) => servidor.rpc("submit_payment_proof", { p_order: id, p_path: ruta });
    expect((await subir(b.id, `${a.id}/ajeno.jpg`)).error?.message).toBe("no_recibe_comprobante");
    expect((await subir(b.id)).error).toBeNull();
    expect((await servidor.rpc("cancel_order", { p_order: b.id })).error?.message).toBe("no_se_puede_cancelar");
    await servidor.from("orders").update({ payment_due_at: "2020-01-01T00:00:00Z" }).in("id", [a.id, b.id]);
    await servidor.rpc("expire_unpaid_orders");
    const estado = ok(await servidor.from("orders").select("id, status, payments(status)").in("id", [a.id, b.id]));
    expect(estado.find((x) => x.id === a.id)!.status).toBe("cancelado");
    expect(estado.find((x) => x.id === b.id)).toMatchObject({ status: "pago_pendiente", payments: [{ status: "en_revision" }] });
    expect((await subir(a.id, `${a.id}/tarde.jpg`)).error?.message).toBe("no_recibe_comprobante");
  });
  it("el navegador no puede llamar las funciones de compra ni ver pedidos ajenos", async () => {
    const { id } = await comprarBien([["cruceB", 1]], { user: u.persona.id });
    for (const db of [nuevo(publica), u.otra.db, u.negocio.db]) {
      for (const r of [db.rpc("create_order", { p: {} }), db.rpc("checkout_quote", { p_user: u.negocio.id, p_items: [] }), db.rpc("cancel_order", { p_order: id }), db.rpc("submit_payment_proof", { p_order: id, p_path: "x" }), db.rpc("expire_unpaid_orders")]) {
        expect((await r).error?.code).toBe("42501");
      }
      expect((await db.from("orders").select("id").eq("id", id)).data ?? []).toEqual([]);
    }
    expect(ok(await u.persona.db.from("orders").select("id").eq("id", id))).toHaveLength(1);
    expect((await u.persona.db.from("order_item_costs").select("*")).data).toEqual([]);
  });
  it("con Juyendo cobra la tarifa del servidor en cualquier municipio y no permite pago al recibir", async () => {
    const carrier = { cents: 29778, min_days: 1, max_days: 4, free_from_cents: null as number | null, detail: { total: 29778 } };
    const q = async (c: typeof carrier) => ok(await servidor.rpc("checkout_quote", { p_items: items([["cruceA", 1]]), p_municipality: SIN_ZONA, p_sector: "Centro", p_carrier: c })) as unknown as Cotizacion & { zone: { method: string } };
    const x = await q(carrier);
    expect(x).toMatchObject({ shipping_cents: 29778, total_cents: x.subtotal_cents + 29778, cod_error: "zona", zone: { method: "juyendo", is_free: false } });
    expect(await q({ ...carrier, free_from_cents: 1 })).toMatchObject({ shipping_cents: 0, zone: { is_free: true } });
    const extra = { carrier, recipient_document: "40212345678" };
    expect(await comprar([["cruceA", 1]], { municipality: SIN_ZONA, extra, total: x.total_cents - 1 })).toEqual({ error: "total_cambio" });
    expect(await comprar([["cruceA", 1]], { municipality: SIN_ZONA, extra, total: x.total_cents, method: "contra_entrega" })).toEqual({ error: "metodo_no_disponible" });
    const o = await comprar([["cruceA", 1]], { user: u.persona.id, municipality: SIN_ZONA, extra, total: x.total_cents }) as { id: string };
    expect(ok(await servidor.from("orders").select("shipping_cents, shipping_method, carrier_quote").eq("id", o.id).single())).toEqual({ shipping_cents: 29778, shipping_method: "juyendo", carrier_quote: { total: 29778 } });
    expect(ok(await servidor.from("order_recipients").select("document").eq("order_id", o.id).single()).document).toBe("40212345678");
    // La cédula no se lee desde el navegador, ni siquiera la propia; tampoco se puede escribir.
    for (const db of [nuevo(publica), u.otra.db, u.persona.db]) {
      expect((await db.from("order_recipients").select("document").eq("order_id", o.id)).data ?? []).toEqual([]);
      expect((await db.from("order_recipients").insert({ order_id: o.id, document: "40212345678" })).error?.code).toBe("42501");
    }
  });
});
