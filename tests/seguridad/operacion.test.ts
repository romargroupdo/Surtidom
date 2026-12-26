/** Operación diaria con la sesión de cada rol: estados, pagos, almacenes, entregas y devoluciones. */
import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, Enums, Json } from "@/lib/supabase/types";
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
const bien = async (r: PromiseLike<{ error: unknown }>) => { const { error } = await r; if (error) throw error; };
const falla = async (r: PromiseLike<{ error: { message: string } | null }>) => (await r).error?.message ?? "sin error";

const marca = `op${randomUUID().slice(0, 6)}`;
const ZONA = "DO060201";
const u: Record<string, { id: string; db: Db }> = {};
const v: Record<string, string> = {};
const productos: string[] = [], pedidos: string[] = [], zonas: string[] = [], traslados: string[] = [], fotos: string[] = [];
let sd = "", lv = "";
const tel = () => `829${randomInt(1_000_000, 9_999_999)}`;

async function variante(nombre: string, enSd: number, enLv: number, combo?: [string, number][]) {
  const seller = ok(await servidor.from("sellers").select("id").limit(1).single()).id;
  const cat = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
  const p = ok(await servidor.from("products").insert({ seller_id: seller, category_id: cat, name: `${marca} ${nombre}`, slug: `${marca}-${nombre.toLowerCase()}`, is_active: true, type: combo ? "combo" : "simple" }).select("id").single()).id;
  productos.push(p);
  v[nombre] = ok(await servidor.from("product_variants").insert({ product_id: p, sku: `${marca}-${nombre}`, price_cents: 11800 }).select("id").single()).id;
  ok(await servidor.from("variant_costs").insert({ variant_id: v[nombre], cost_cents: 4000 }).select());
  if (combo) ok(await servidor.from("bundle_items").insert(combo.map(([c, quantity]) => ({ bundle_variant_id: v[nombre], component_variant_id: v[c], quantity }))).select());
  else ok(await servidor.from("inventory_levels").insert([{ warehouse_id: sd, variant_id: v[nombre], on_hand: enSd }, { warehouse_id: lv, variant_id: v[nombre], on_hand: enLv }]).select());
}
/** [existencia, apartado] en Santo Domingo y en La Vega. */
const nivel = async (n: string) => {
  const r = await pg.query("select warehouse_id, on_hand, reserved from inventory_levels where variant_id = $1", [v[n]]);
  return [sd, lv].map((w) => { const x = r.rows.find((y) => y.warehouse_id === w); return x ? [x.on_hand, x.reserved] : [0, 0]; });
};
async function comprar(n: string, quantity: number, o: { method?: string; user?: string; phone?: string } = {}) {
  const items = [{ variant_id: v[n], quantity }], phone = o.phone ?? tel();
  const q = ok(await servidor.rpc("checkout_quote", { p_user: o.user, p_items: items, p_municipality: ZONA, p_sector: "Centro", p_phone: phone })) as { total_cents: number };
  const d = ok(await servidor.rpc("create_order", { p: {
    key: randomUUID(), user_id: o.user ?? null, guest_token_hash: o.user ? null : "hash", items, name: "Ana", phone, municipality: ZONA, sector: "Centro",
    street: "Calle 1", house_number: "1", reference: "Frente al parque", method: o.method ?? "contra_entrega", coupon: null, expected_total: q.total_cents,
  } })) as { id: string };
  pedidos.push(d.id);
  return d.id;
}
const estado = (db: Db, id: string, s: Enums<"order_status">, nota?: string) => db.rpc("set_order_status", { p_order: id, p_status: s, p_note: nota });
async function avanzar(id: string, hasta: Enums<"order_status">, desde: Enums<"order_status"> = "recibido") {
  const pasos = ["recibido", "confirmado", "preparando", "despachado", "en_camino"] as const;
  for (const s of pasos.slice(pasos.indexOf(desde as "recibido") + 1, pasos.indexOf(hasta as "recibido") + 1)) await bien(estado(u.almacen.db, id, s));
}
async function foto(id: string) {
  const ruta = `${id}/${randomUUID()}.png`;
  const r = await servidor.storage.from("entregas").upload(ruta, Buffer.from("\x89PNG\r\n", "latin1"), { contentType: "image/png" });
  if (r.error) throw r.error;
  fotos.push(ruta);
  return ruta;
}
const pedido = async (id: string) => ok(await servidor.from("orders").select("status, needs_transfer, warehouse_id, payment_due_at, payments(id, status)").eq("id", id).single());

beforeAll(async () => {
  await pg.connect();
  const alm = ok(await servidor.from("warehouses").select("id, is_primary"));
  sd = alm.find((a) => a.is_primary)!.id;
  lv = alm.find((a) => !a.is_primary)!.id;
  await Promise.all(["persona", "admin", "almacen", "almacenLv", "repartidor", "repartidor2"].map(async (n) => {
    const db = nuevo(publica);
    u[n] = { id: await registrarse(db, servidor, `${n.toLowerCase()}-${marca}@prueba.test`), db };
  }));
  ok(await servidor.from("staff_members").insert([
    { user_id: u.admin.id, role: "admin" }, { user_id: u.almacen.id, role: "almacen" }, { user_id: u.almacenLv.id, role: "almacen", warehouse_id: lv },
    { user_id: u.repartidor.id, role: "repartidor" }, { user_id: u.repartidor2.id, role: "repartidor" },
  ]).select());
  await variante("normal", 100, 100);
  await variante("soloLv", 0, 20);
  await variante("soloSd", 20, 0);
  await variante("ajuste", 10, 0);
  await variante("manual", 10, 0);
  await variante("pieza", 40, 0);
  await variante("combo", 0, 0, [["pieza", 2]]);
  const z = ok(await servidor.from("shipping_zones").insert({ name: marca, cost_cents: 10000, min_days: 1, max_days: 2, method: "motorista", preferred_warehouse_id: sd, allows_cod: true }).select("id").single());
  zonas.push(z.id);
  ok(await servidor.from("shipping_zone_areas").insert({ zone_id: z.id, municipality_code: ZONA }).select());
});
afterAll(async () => {
  const vs = Object.values(v), us = Object.values(u).map((x) => x.id);
  if (fotos.length) await servidor.storage.from("entregas").remove(fotos);
  await pg.query("delete from inventory_movements where variant_id = any($1)", [vs]);
  await pg.query("delete from stock_transfers where order_id = any($1) or id = any($2)", [pedidos, traslados]);
  await pg.query("delete from juyendo_events where id in (select 'evt_' || external_id from juyendo_shipments where order_id = any($1))", [pedidos]);
  await pg.query("delete from orders where id = any($1)", [pedidos]);
  await pg.query("delete from shipping_zones where id = any($1)", [zonas]);
  await pg.query("delete from bundle_items where bundle_variant_id = any($1)", [vs]);
  await pg.query("delete from inventory_levels where variant_id in (select id from product_variants where product_id = any($1))", [productos]);
  await pg.query("delete from products where id = any($1)", [productos]);
  await pg.query("delete from brands where name = $1", [`Marca ${marca}`]);
  await pg.query("begin");
  await pg.query("set local session_replication_role = replica"); // permite retirar al admin de prueba
  await pg.query("delete from staff_members where user_id = any($1)", [us]);
  await pg.query("commit");
  await pg.query("delete from auth.users where id = any($1)", [us]);
  await pg.end();
});

describe("permisos", () => {
  it("nadie fuera del equipo opera; el repartidor no toca panel, dinero ni existencia", async () => {
    const id = await comprar("normal", 1, { user: u.persona.id });
    const pago = (await pedido(id)).payments[0].id;
    const cero = randomUUID();
    const todas = (db: Db) => [
      estado(db, id, "confirmado"), db.rpc("review_payment", { p_payment: pago, p_approve: true }), db.rpc("mark_refunded", { p_payment: pago }),
      db.rpc("assign_courier", { p_order: id, p_courier: u.repartidor.id }), db.rpc("change_warehouse", { p_order: id, p_warehouse: lv }),
      db.rpc("save_shipment", { p_order: id, p_carrier: "x", p_number: "1", p_url: "" }), db.rpc("deliver_order", { p_order: id, p_received_by: "Ana" }),
      db.rpc("fail_delivery", { p_order: id, p_reason: "No estaba" }), db.rpc("set_cod_blocked", { p_blocked: false, p_user: u.persona.id }),
      db.rpc("adjust_stock", { p_warehouse: sd, p_variant: v.ajuste, p_type: "entrada", p_quantity: 5 }), db.rpc("set_min_stock", { p_warehouse: sd, p_variant: v.ajuste, p_min: 5 }),
      db.rpc("create_transfer", { p_from: sd, p_to: lv, p_items: [] }), db.rpc("advance_transfer", { p_transfer: cero, p_status: "recibido" }),
      db.rpc("create_return", { p_item: cero, p_quantity: 1, p_reason: "Roto" }), db.rpc("review_return", { p_return: cero, p_status: "apta" }),
      db.rpc("inventory_search"), db.rpc("juyendo_begin", { p_order: id }), db.rpc("juyendo_sync", { p_envio: {} }), db.rpc("juyendo_discard", { p_id: cero }), db.from("juyendo_shipments").select("id"), db.from("juyendo_events").select("id"), db.rpc("panel_summary"), db.rpc("sales_report", { p_from: "2026-01-01", p_to: "2026-01-31" }), db.rpc("sales_dashboard", { p_from: "2026-01-01", p_to: "2026-01-31", p_prev_from: "2025-12-01", p_prev_to: "2025-12-31" }), db.rpc("save_payment_fee", { p_payment: pago, p_fee_cents: 1 }), db.rpc("save_product", { p: {} }), db.rpc("save_zone", { p: {} }), db.rpc("find_user_by_email", { p_email: "x" }),
    ];
    for (const [n, db] of [["visitante", nuevo(publica)], ["persona", u.persona.db], ["repartidor ajeno", u.repartidor2.db]] as const) {
      const r = await Promise.all(todas(db));
      expect(r.map((x) => x.error?.code), n).toEqual(r.map(() => "42501"));
    }
    // El encargado opera, pero no toca dinero, productos ni zonas.
    for (const r of [u.almacen.db.rpc("juyendo_begin", { p_order: id }), u.almacen.db.rpc("juyendo_sync", { p_envio: {} }), u.almacen.db.from("juyendo_shipments").select("id"), u.almacen.db.rpc("sales_dashboard", { p_from: "2026-01-01", p_to: "2026-01-31", p_prev_from: "2025-12-01", p_prev_to: "2025-12-31" }), u.almacen.db.rpc("sales_report", { p_from: "2026-01-01", p_to: "2026-01-31" }), u.almacen.db.rpc("save_payment_fee", { p_payment: pago, p_fee_cents: 1 }), u.almacen.db.rpc("review_payment", { p_payment: pago, p_approve: true }), u.almacen.db.rpc("mark_refunded", { p_payment: pago }), u.almacen.db.rpc("save_product", { p: {} }),
      u.almacen.db.rpc("save_zone", { p: {} }), u.almacen.db.rpc("set_cod_blocked", { p_blocked: true, p_user: u.persona.id }), u.almacen.db.rpc("save_shipment", { p_order: id, p_carrier: "", p_number: "", p_url: "", p_cost_cents: 100 })]) {
      expect((await r).error?.code).toBe("42501");
    }
  });
  it("el encargado de un almacén no mueve la existencia de otro", async () => {
    const db = u.almacenLv.db;
    expect(await falla(db.rpc("adjust_stock", { p_warehouse: sd, p_variant: v.ajuste, p_type: "entrada", p_quantity: 1 }))).toBe("otro_almacen");
    expect(await falla(db.rpc("create_transfer", { p_from: sd, p_to: lv, p_items: [{ variant_id: v.ajuste, quantity: 1 }] }))).toBe("otro_almacen");
    await bien(db.rpc("set_min_stock", { p_warehouse: lv, p_variant: v.ajuste, p_min: 0 }));
  });
  it("el encargado no recibe ventas ni ganancia en el resumen", async () => {
    const a = ok(await u.almacen.db.rpc("panel_summary")) as Record<string, Json>;
    expect(Object.keys(a).sort()).toEqual(["atender", "devoluciones", "fallidos", "por_agotarse", "traslados"]);
    expect(ok(await u.admin.db.rpc("panel_summary"))).toHaveProperty("ventas");
  });
});

describe("pedido de principio a fin", () => {
  it("pago al recibir: descuenta al despachar, entrega con foto y registra quién lo hizo", async () => {
    const antes = await nivel("normal");
    const id = await comprar("normal", 2);
    expect(await falla(estado(u.almacen.db, id, "despachado"))).toMatch(/no valido/);
    await avanzar(id, "despachado");
    expect(await nivel("normal")).toEqual([[antes[0][0] - 2, antes[0][1]], antes[1]]);

    expect(await falla(estado(u.repartidor.db, id, "en_camino"))).toBe("No autorizado");
    expect((await u.repartidor.db.from("orders").select("id").eq("id", id)).data).toEqual([]);
    expect(await falla(u.almacen.db.rpc("assign_courier", { p_order: id, p_courier: u.persona.id }))).toBe("repartidor_no_valido");
    await bien(u.almacen.db.rpc("assign_courier", { p_order: id, p_courier: u.repartidor.id }));
    expect((await u.repartidor.db.from("orders").select("id").eq("id", id)).data).toHaveLength(1);
    await bien(estado(u.repartidor.db, id, "en_camino"));
    expect(await falla(estado(u.repartidor.db, id, "entregado"))).toMatch(/No autorizado|usa_entrega/);

    const entregar = (db: Db, p_photo?: string) => db.rpc("deliver_order", { p_order: id, p_received_by: "Pedro", p_photo });
    expect(await falla(entregar(u.repartidor.db))).toBe("falta_foto");
    expect(await falla(entregar(u.repartidor.db, `${id}/no-existe.png`))).toBe("falta_foto");
    expect(await falla(entregar(u.repartidor.db, await foto(randomUUID())))).toBe("falta_foto");
    expect(await falla(entregar(u.repartidor2.db, await foto(id)))).toBe("No autorizado");
    await bien(entregar(u.repartidor.db, await foto(id)));
    expect(await pedido(id)).toMatchObject({ status: "entregado", payments: [{ status: "aprobado" }] });
    expect(await falla(entregar(u.repartidor.db, await foto(id)))).toBe("estado_repetido");
    const h = ok(await servidor.from("order_status_history").select("to_status, changed_by").eq("order_id", id).order("id"));
    expect(h.at(-1)).toEqual({ to_status: "entregado", changed_by: u.repartidor.id });
  });
  it("transferencia: no se confirma sin aprobar; rechazar da tiempo para corregir", async () => {
    const id = await comprar("normal", 1, { method: "transferencia" });
    const pago = (await pedido(id)).payments[0].id;
    const revisar = (p_approve: boolean, p_note?: string) => u.admin.db.rpc("review_payment", { p_payment: pago, p_approve, p_note });
    const subir = () => bien(servidor.rpc("submit_payment_proof", { p_order: id, p_path: `${id}/${randomUUID()}.jpg` }));
    expect(await falla(estado(u.admin.db, id, "confirmado"))).toBe("falta_pago");
    await subir();
    expect(await falla(estado(u.admin.db, id, "cancelado", "Sin pago"))).toBe("revisa_pago");
    expect(await falla(revisar(false))).toBe("falta_motivo");
    await servidor.from("orders").update({ payment_due_at: "2020-01-01T00:00:00Z" }).eq("id", id);
    await bien(revisar(false, "No se lee el monto"));
    expect(Date.parse((await pedido(id)).payment_due_at!)).toBeGreaterThan(Date.now() + 3_600_000);
    await bien(servidor.rpc("expire_unpaid_orders"));
    expect((await pedido(id)).status).toBe("pago_pendiente");
    await subir();
    const dos = await Promise.all([revisar(true), revisar(true)]);
    expect(dos.filter((x) => !x.error)).toHaveLength(1);
    expect(await pedido(id)).toMatchObject({ status: "confirmado", payments: [{ status: "aprobado" }] });

    expect(await falla(estado(u.almacen.db, id, "cancelado", "Cliente desistió"))).toBe("No autorizado"); // ya está pagado
    expect(await falla(u.admin.db.rpc("mark_refunded", { p_payment: pago }))).toBe("no_se_puede_reembolsar");
    expect(await falla(estado(u.admin.db, id, "cancelado"))).toBe("falta_motivo");
    await bien(estado(u.admin.db, id, "cancelado", "Cliente desistió"));
    await bien(u.admin.db.rpc("mark_refunded", { p_payment: pago }));
    expect((await pedido(id)).payments[0].status).toBe("reembolsado");
  });
  it("rechazo en la puerta: cuenta una vez y bloquea el pago al recibir, también al invitado", async () => {
    const phone = tel();
    const casos = [{ id: await comprar("normal", 1, { user: u.persona.id }), user: u.persona.id, phone: undefined }, { id: await comprar("normal", 1, { phone }), user: undefined, phone }];
    for (const c of casos) {
      await bien(u.almacen.db.rpc("assign_courier", { p_order: c.id, p_courier: u.repartidor.id }));
      await avanzar(c.id, "en_camino");
      expect(await falla(u.repartidor.db.rpc("fail_delivery", { p_order: c.id, p_reason: "" }))).toBe("falta_motivo");
      for (let i = 0; i < 2; i++) {
        await bien(u.repartidor.db.rpc("fail_delivery", { p_order: c.id, p_reason: "No lo quiso recibir", p_rejected: true }));
        if (!i) await bien(estado(u.repartidor.db, c.id, "en_camino"));
      }
      const cod = async () => (ok(await servidor.rpc("checkout_quote", { p_user: c.user, p_items: [{ variant_id: v.normal, quantity: 1 }], p_municipality: ZONA, p_sector: "Centro", p_phone: c.phone ?? tel() })) as { cod_error: string | null }).cod_error;
      expect(await cod()).toBeTruthy();
      await bien(u.admin.db.rpc("set_cod_blocked", { p_blocked: false, p_user: c.user, p_phone: c.phone }));
      expect(await cod()).toBeNull();
    }
    expect(ok(await servidor.from("profiles").select("rejected_deliveries").eq("id", u.persona.id).single()).rejected_deliveries).toBe(1);
  });
});

describe("almacenes", () => {
  it("cambiar de almacén mueve lo apartado solo si el nuevo lo tiene todo", async () => {
    const antes = await nivel("normal");
    const id = await comprar("normal", 3);
    await bien(u.almacen.db.rpc("change_warehouse", { p_order: id, p_warehouse: lv }));
    expect(await nivel("normal")).toEqual([antes[0], [antes[1][0], antes[1][1] + 3]]);
    const b = await comprar("soloSd", 3), previo = await nivel("soloSd");
    expect(await falla(u.almacen.db.rpc("change_warehouse", { p_order: b, p_warehouse: lv }))).toBe("almacen_incompleto");
    expect(await nivel("soloSd")).toEqual(previo);
  });
  it("traslado de un pedido: bloquea el despacho hasta recibirlo y luego sale del principal", async () => {
    // Uno de cada almacén: ninguno lo tiene completo.
    const items = [{ variant_id: v.soloSd, quantity: 1 }, { variant_id: v.soloLv, quantity: 2 }];
    const crear = async () => {
      const phone = tel();
      const q = ok(await servidor.rpc("checkout_quote", { p_items: items, p_municipality: ZONA, p_sector: "Centro", p_phone: phone })) as { total_cents: number };
      const { id } = ok(await servidor.rpc("create_order", { p: { key: randomUUID(), user_id: null, guest_token_hash: "h", items, name: "Ana", phone, municipality: ZONA, sector: "Centro", street: "Calle 1", house_number: "1", reference: "Parque", method: "contra_entrega", coupon: null, expected_total: q.total_cents } })) as { id: string };
      pedidos.push(id);
      return { id, t: ok(await servidor.from("stock_transfers").select("id").eq("order_id", id).single()).id };
    };
    const [antesSd, antesLv] = [await nivel("soloSd"), await nivel("soloLv")];
    const { id, t } = await crear();
    const mover = (p_status: Enums<"transfer_status">, db = u.almacen.db) => db.rpc("advance_transfer", { p_transfer: t, p_status });
    await avanzar(id, "preparando");
    expect(await falla(estado(u.almacen.db, id, "despachado"))).toMatch(/traslado/);
    expect(await falla(mover("cancelado"))).toBe("traslado_de_pedido");
    await bien(mover("en_transito"));
    expect(await falla(u.almacen.db.rpc("change_warehouse", { p_order: id, p_warehouse: lv }))).toBe("traslado_en_camino");
    expect(await falla(mover("recibido", u.almacenLv.db))).toBe("otro_almacen");
    await bien(mover("recibido"));
    expect(await falla(mover("recibido"))).toBe("traslado_cerrado");
    expect(await nivel("soloLv")).toEqual([[antesLv[0][0] + 2, antesLv[0][1] + 2], [antesLv[1][0] - 2, antesLv[1][1]]]);
    await bien(estado(u.almacen.db, id, "despachado"));
    expect(await nivel("soloLv")).toEqual([antesLv[0], [antesLv[1][0] - 2, antesLv[1][1]]]);
    expect(await nivel("soloSd")).toEqual([[antesSd[0][0] - 1, antesSd[0][1]], antesSd[1]]);

    // Cancelar con el traslado en camino suelta todo y cierra el traslado.
    const previo = [await nivel("soloSd"), await nivel("soloLv")];
    const b = await crear();
    await bien(u.almacen.db.rpc("advance_transfer", { p_transfer: b.t, p_status: "en_transito" }));
    await bien(estado(u.almacen.db, b.id, "cancelado", "Cliente desistió"));
    expect([await nivel("soloSd"), await nivel("soloLv")]).toEqual(previo);
    expect(await falla(u.almacen.db.rpc("advance_transfer", { p_transfer: b.t, p_status: "recibido" }))).toBe("traslado_cerrado");
  });
  it("entradas y ajustes: piden motivo y nunca dejan menos de lo apartado", async () => {
    const mover = (p_type: "entrada" | "ajuste", p_quantity: number, p_reason?: string) => u.almacen.db.rpc("adjust_stock", { p_warehouse: sd, p_variant: v.ajuste, p_type, p_quantity, p_reason });
    await bien(mover("entrada", 5));
    expect(await falla(mover("ajuste", -1))).toBe("falta_motivo");
    expect(await falla(mover("entrada", -1))).toBe("cantidad_no_valida");
    await comprar("ajuste", 10);
    expect(await falla(mover("ajuste", -6, "Conteo"))).toBe("existencia_insuficiente");
    const r = await Promise.all([mover("ajuste", -4, "Conteo"), mover("ajuste", -4, "Conteo")]);
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    expect((await nivel("ajuste"))[0]).toEqual([11, 10]);
    expect(await falla(u.almacen.db.rpc("adjust_stock", { p_warehouse: sd, p_variant: v.combo, p_type: "entrada", p_quantity: 1 }))).toBe("combo_sin_existencia");
    const m = ok(await servidor.from("inventory_movements").select("type, quantity, created_by").eq("variant_id", v.ajuste).order("id"));
    expect(m).toEqual([{ type: "entrada", quantity: 5, created_by: u.almacen.id }, { type: "ajuste", quantity: -4, created_by: u.almacen.id }]);
  });
  it("traslado manual: aparta en el origen, y cancelar lo devuelve", async () => {
    const crear = (quantity: number) => u.almacen.db.rpc("create_transfer", { p_from: sd, p_to: lv, p_items: [{ variant_id: v.manual, quantity }] });
    expect(await falla(crear(11))).toBe("existencia_insuficiente");
    const [a, b] = [ok(await crear(4)), ok(await crear(6))];
    traslados.push(a, b);
    expect(await falla(crear(1))).toBe("existencia_insuficiente");
    await bien(u.almacen.db.rpc("advance_transfer", { p_transfer: a, p_status: "recibido" }));
    await bien(u.almacen.db.rpc("advance_transfer", { p_transfer: b, p_status: "cancelado" }));
    expect(await nivel("manual")).toEqual([[6, 0], [4, 0]]);
  });
  it("busca en el inventario por nombre, SKU o por agotarse", async () => {
    const buscar = async (p_text: string, p_low = false) => ok(await u.almacen.db.rpc("inventory_search", { p_text, p_low })).map((x) => x.variant_id);
    expect(await buscar(`${marca} manual`)).toEqual([v.manual]);
    expect(await buscar(`${marca}-pieza`)).toEqual([v.pieza]);
    expect(await buscar(marca, true)).toEqual([]);
    await bien(u.almacen.db.rpc("set_min_stock", { p_warehouse: sd, p_variant: v.manual, p_min: 6 }));
    expect(await buscar(marca, true)).toEqual([v.manual]);
  });
});

describe("devoluciones", () => {
  it("solo vuelve a existencia lo que el administrador confirma como bueno, una vez y por piezas", async () => {
    const id = await comprar("combo", 3);
    await avanzar(id, "en_camino");
    await bien(u.almacen.db.rpc("deliver_order", { p_order: id, p_received_by: "Ana" }));
    const antes = await nivel("pieza");
    const item = ok(await servidor.from("order_items").select("id").eq("order_id", id).single()).id;
    const pedir = (p_quantity: number) => u.almacen.db.rpc("create_return", { p_item: item, p_quantity, p_reason: "No enciende" });
    expect(await falla(pedir(4))).toBe("cantidad_no_valida");
    await bien(pedir(1));
    expect(await falla(pedir(3))).toBe("cantidad_no_valida");
    await bien(estado(u.almacen.db, id, "devuelto", "Devolvió el resto"));
    const lista = ok(await servidor.from("returns").select("id, quantity").eq("order_id", id).order("quantity"));
    expect(lista.map((x) => x.quantity)).toEqual([1, 2]);
    const revisar = (db: Db, i: number, p_status: Enums<"return_status">, p_warehouse?: string) => db.rpc("review_return", { p_return: lista[i].id, p_status, p_warehouse });
    expect(await falla(revisar(u.admin.db, 0, "apta", sd))).toBe("devolucion_cerrada");
    for (const i of [0, 1]) await bien(revisar(u.almacen.db, i, "recibida"));
    expect(await nivel("pieza")).toEqual(antes);
    expect(await falla(revisar(u.almacen.db, 1, "apta", sd))).toBe("No autorizado");
    await bien(revisar(u.admin.db, 0, "no_apta"));
    const dos = await Promise.all([revisar(u.admin.db, 1, "apta", sd), revisar(u.admin.db, 1, "apta", sd)]);
    expect(dos.filter((x) => !x.error)).toHaveLength(1);
    expect(await nivel("pieza")).toEqual([[antes[0][0] + 4, antes[0][1]], antes[1]]);
  });
});

describe("productos y zonas", () => {
  const base = (cambios: Record<string, Json> = {}, variante: Record<string, Json> = {}) => ({
    name: `${marca} nuevo`, slug: `${marca}-nuevo`, brand: `Marca ${marca}`, itbis_rate: 0.18, is_featured: false, is_active: true, min_quantity: 6, sale_unit: "unidad", units_per_box: null,
    variants: [{ sku: `${marca}-n1`, name: "Negro", price_cents: 20000, offer_cents: null, weight_grams: 100, is_active: true, cost_cents: 7000, tiers: [{ min: 6, max: 23, price_cents: 15000 }, { min: 24, max: null, price_cents: 13500 }], ...variante }],
    ...cambios,
  });
  it("guarda todo o nada", async () => {
    const category_id = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
    const guardar = (c = {}, x = {}) => u.admin.db.rpc("save_product", { p: base({ category_id, ...c }, x) as Json });
    expect(await falla(guardar({}, { tiers: [{ min: 6, max: 30, price_cents: 1 }, { min: 24, max: null, price_cents: 1 }] }))).toMatch(/sin_solape/);
    expect(ok(await servidor.from("products").select("id").eq("slug", `${marca}-nuevo`))).toEqual([]);
    const id = ok(await guardar());
    productos.push(id);
    const una = ok(await servidor.from("product_variants").select("id, variant_costs(cost_cents), price_tiers(price_cents)").eq("product_id", id).single());
    expect(una).toMatchObject({ variant_costs: { cost_cents: 7000 }, price_tiers: [{}, {}] });
    expect(await falla(guardar({ id }, { id: v.normal }))).toBe("variante_ajena");
    ok(await guardar({ id }, { id: una.id, price_cents: 25000, tiers: [], cost_cents: null }));
    expect(ok(await servidor.from("product_variants").select("price_cents, variant_costs(cost_cents), price_tiers(price_cents)").eq("id", una.id).single())).toEqual({ price_cents: 25000, variant_costs: null, price_tiers: [] });
    expect(await falla(guardar({ slug: `${marca}-c2`, type: "combo" }, { sku: `${marca}-c2`, components: [{ sku: "no-existe", quantity: 1 }] }))).toBe("pieza_no_encontrada");
  });
  it("un municipio no queda en dos zonas y el cambio fallido no se guarda", async () => {
    const zona = { name: `${marca} dos`, cost_cents: 100, min_days: 1, max_days: 2, method: "motorista", allows_cod: false, is_active: true };
    expect(await falla(u.admin.db.rpc("save_zone", { p: { ...zona, areas: [{ municipality_code: ZONA, sector: null }] } }))).toMatch(/areas_unica/);
    expect(ok(await servidor.from("shipping_zones").select("id").eq("name", zona.name))).toEqual([]);
    zonas.push(ok(await u.admin.db.rpc("save_zone", { p: { ...zona, areas: [{ municipality_code: ZONA, sector: "Los Pinos" }] } })));
  });
});

describe("Juyendo", () => {
  let reloj = Date.parse("2026-10-01T10:00:00Z");
  const codigo = () => `EN${randomInt(100_000_000, 999_999_999)}M`;
  const envio = (id: string, code: string | null, estado: string | null, mas: Record<string, Json> = {}) => ({
    id, codigo_orden: code, modo: "produccion", confirmacion: "confirmado", estado: estado && { codigo: estado, nombre: estado, actualizado_en: new Date((reloj += 60_000)).toISOString() }, cobro: { total: 341.51, ajuste_por_medidas: null }, ...mas,
  });
  const sync = async (p_envio: Json, o: { p_id?: string; p_event?: string; p_reason?: string } = {}) => ok(await servidor.rpc("juyendo_sync", { p_envio, ...o }).then((r) => ({ data: { v: r.data }, error: r.error }))).v;
  const empezar = async (id: string) => ok(await u.admin.db.rpc("juyendo_begin", { p_order: id }));
  const costo = async (id: string) => (await pg.query("select k.cost_cents::int c, s.tracking_number n from shipments s left join shipment_costs k on k.shipment_id = s.id where s.order_id = $1", [id])).rows[0];
  const estadoDe = async (id: string) => (await pedido(id)).status;
  async function pagado(cantidad = 1) {
    const id = await comprar("normal", cantidad, { method: "transferencia" });
    await pg.query("update payments set status = 'aprobado', approved_at = now() where order_id = $1", [id]);
    await pg.query("update orders set status = 'confirmado' where id = $1", [id]);
    return id;
  }

  it("solo admite pedidos confirmados y ya cobrados, uno a la vez", async () => {
    const sinConfirmar = await comprar("normal", 1), alRecibir = await comprar("normal", 1);
    await avanzar(alRecibir, "confirmado");
    expect(await falla(u.admin.db.rpc("juyendo_begin", { p_order: sinConfirmar }))).toBe("juyendo_estado");
    expect(await falla(u.admin.db.rpc("juyendo_begin", { p_order: alRecibir }))).toBe("juyendo_no_cobra");
    const id = await pagado();
    const [a, b] = await Promise.all([empezar(id), empezar(id)]); // dos toques: la misma clave
    expect(a).toBe(b);
    await sync(envio(randomUUID(), codigo(), "orden_creada"), { p_id: a });
    expect(await falla(u.admin.db.rpc("juyendo_begin", { p_order: id }))).toBe("juyendo_ya_enviado");
    expect(await falla(estado(u.admin.db, id, "cancelado", "Ya no lo quiere"))).toBe("juyendo_cancela_primero");
    expect(await falla(u.admin.db.rpc("change_warehouse", { p_order: id, p_warehouse: lv }))).toBe("juyendo_cancela_primero");
  });
  it("los avisos llevan el pedido hasta la entrega, sin repetir ni retroceder", async () => {
    const antes = await nivel("normal"), id = await pagado(2), j = await empezar(id), x = randomUUID(), c = codigo();
    expect(await sync(envio(x, c, "orden_creada"), { p_id: j })).toBe(true);
    expect([await estadoDe(id), await costo(id)]).toEqual(["confirmado", { c: 34151, n: c }]);
    await sync(envio(x, c, "en_camino")); // el mensajero va a recogerlo: aún no ha salido
    expect(await estadoDe(id)).toBe("confirmado");
    const viejo = envio(x, c, "mensajero_asignado");
    await sync(envio(x, c, "recogido"), { p_event: `evt_${x}` });
    expect(await estadoDe(id)).toBe("despachado");
    expect((await nivel("normal"))[0][0]).toBe(antes[0][0] - 2);
    await sync(envio(x, c, "en_ruta_entrega", { cobro: { total: 341.51, ajuste_por_medidas: 50 } }));
    expect([await estadoDe(id), (await costo(id)).c]).toEqual(["en_camino", 39151]);
    await sync(viejo);
    await sync(envio(x, c, "entregado"), { p_event: `evt_${x}` }); // mismo aviso: se ignora
    expect(await estadoDe(id)).toBe("en_camino");
    await sync(envio(x, c, "entrega_fallida"), { p_reason: "No estaba" });
    expect(await estadoDe(id)).toBe("intento_fallido");
    await sync(envio(x, c, "en_ruta_entrega"));
    await sync(envio(x, c, "entregado"));
    expect(await estadoDe(id)).toBe("entregado");
    const h = (await pg.query("select to_status, note from order_status_history where order_id = $1 order by id", [id])).rows;
    expect(h.map((r) => r.to_status)).toEqual(["pago_pendiente", "confirmado", "preparando", "despachado", "en_camino", "intento_fallido", "en_camino", "entregado"]);
    expect(h.find((r) => r.to_status === "intento_fallido").note).toBe("No estaba");
  });
  it("aunque se pierdan avisos llega al estado correcto; devuelto deja los artículos por revisar", async () => {
    const id = await pagado(3), x = randomUUID();
    await sync(envio(x, codigo(), "devuelto"), { p_id: await empezar(id), p_reason: "Dirección errada" });
    expect(await estadoDe(id)).toBe("devuelto");
    expect((await pg.query("select quantity, reason, status from returns where order_id = $1", [id])).rows).toEqual([{ quantity: 3, reason: "Dirección errada", status: "solicitada" }]);
  });
  it("cancelar libera el pedido y guarda solo el cargo; se puede enviar otra vez", async () => {
    const id = await pagado(), x = randomUUID(), c = codigo(), j = await empezar(id);
    await sync(envio(x, c, "orden_creada"), { p_id: j });
    await sync({ ...envio(x, c, "cancelada"), cancelacion: { cargo: 50 } }, { p_id: j });
    await sync(envio(x, c, "cancelada")); // el aviso llega después y no borra el cargo
    await sync(envio(x, c, "recogido"));
    expect([await estadoDe(id), await costo(id)]).toEqual(["confirmado", { c: 5000, n: null }]);
    const otro = await empezar(id);
    expect(otro).not.toBe(j);
    await bien(servidor.rpc("juyendo_discard", { p_id: otro }));
    await bien(estado(u.admin.db, id, "cancelado", "Ya no lo quiere"));
  });
  it("el aviso puede llegar antes que la respuesta; rechazado permite corregir; ajeno se ignora", async () => {
    const id = await pagado(), j = await empezar(id), x = randomUUID();
    const numero = ok(await servidor.from("orders").select("number").eq("id", id).single()).number;
    const pendiente = { ...envio(x, null, null), confirmacion: "pendiente", cobro: null, referencia_externa: numero, creado_en: new Date().toISOString() };
    expect(await sync(pendiente)).toBe(true);
    expect(await sync(pendiente, { p_id: j })).toBe(true);
    expect(await sync({ ...pendiente, confirmacion: "rechazado" }, { p_reason: "Cédula no válida" })).toBe(true);
    expect((await pg.query("select state, reason from juyendo_shipments where id = $1", [j])).rows).toEqual([{ state: "rechazado", reason: "Cédula no válida" }]);
    expect(await empezar(id)).not.toBe(j);
    expect(await sync(envio(randomUUID(), codigo(), "entregado"))).toBe(false);
  });
  it("un envío de prueba no anota gastos y la cédula de quien envía solo la ve el administrador", async () => {
    const id = await pagado();
    await sync(envio(randomUUID(), codigo(), "orden_creada", { modo: "prueba" }), { p_id: await empezar(id) });
    expect((await costo(id)).c).toBeNull();
    const fila = { warehouse_id: lv, sender_name: "Ana", sender_phone: "8095550000", sender_document: "40212345678", address: "Calle 1", latitude: 19.2, longitude: -70.5 };
    expect((await u.almacen.db.from("juyendo_pickups").insert(fila)).error?.code).toBe("42501");
    const { rows } = await pg.query("select 1 from juyendo_pickups where warehouse_id = $1", [lv]);
    if (!rows.length) await bien(u.admin.db.from("juyendo_pickups").insert(fila));
    expect(ok(await u.admin.db.from("juyendo_pickups").select("warehouse_id").eq("warehouse_id", lv))).toHaveLength(1);
    expect(ok(await u.almacen.db.from("juyendo_pickups").select("warehouse_id"))).toEqual([]);
    if (!rows.length) await pg.query("delete from juyendo_pickups where warehouse_id = $1 and sender_name = 'Ana'", [lv]);
  });
});

describe("reportes", () => {
  type Totales = Record<"pedidos" | "total" | "itbis" | "costo" | "envio" | "comision" | "ganancia" | "gasto_devueltos" | "despachados" | "rechazados", number>;
  type R = { totales: Totales; productos: { sku: string; unidades: number; total: number; margen: number }[]; zonas: { total: number; ganancia: number }[]; clientes: { total: number; ganancia: number }[]; pedidos: { numero: string; ganancia: number; comision: number }[] };
  // Días lejanos: las otras pruebas crean pedidos de hoy a la vez.
  const dia = `2021-${String(randomInt(1, 13)).padStart(2, "0")}-${String(randomInt(1, 28)).padStart(2, "0")}`;
  const reporte = async (desde = dia, hasta = dia) => ok(await u.admin.db.rpc("sales_report", { p_from: desde, p_to: hasta })) as unknown as R;
  const mover = (id: string, hora: string) => pg.query("update orders set created_at = $2 where id = $1", [id, `${dia}T${hora}-04:00`]);

  it("la ganancia resta ITBIS, costo, envío y comisión, y todos los cortes suman lo mismo", async () => {
    const vendido = await comprar("normal", 3, { user: u.persona.id });
    const rechazado = await comprar("normal", 1), cancelado = await comprar("normal", 1), otroDia = await comprar("normal", 1);
    await avanzar(vendido, "en_camino");
    await bien(u.admin.db.rpc("save_shipment", { p_order: vendido, p_carrier: "Moto", p_number: "1", p_url: "", p_cost_cents: 5000 }));
    await bien(u.almacen.db.rpc("deliver_order", { p_order: vendido, p_received_by: "Ana" }));
    const pago = (await pedido(vendido)).payments[0].id;
    await bien(u.admin.db.rpc("save_payment_fee", { p_payment: pago, p_fee_cents: 900 }));
    await avanzar(rechazado, "en_camino");
    await bien(u.admin.db.rpc("save_shipment", { p_order: rechazado, p_carrier: "Moto", p_number: "2", p_url: "", p_cost_cents: 7000 }));
    await bien(u.almacen.db.rpc("fail_delivery", { p_order: rechazado, p_reason: "No lo quiso", p_rejected: true }));
    await bien(estado(u.almacen.db, rechazado, "devuelto", "Rechazado"));
    await bien(estado(u.almacen.db, cancelado, "cancelado", "Prueba"));
    await avanzar(otroDia, "confirmado");
    // 23:59 en Santo Domingo ya es el día siguiente en UTC: debe contar en su día.
    await mover(vendido, "23:59:00"); await mover(rechazado, "00:00:00"); await mover(cancelado, "12:00:00");
    // Volver a permitir el pago al recibir no borra el rechazo del reporte.
    const { rows: [{ contact_phone }] } = await pg.query("select contact_phone from orders where id = $1", [rechazado]);
    await bien(u.admin.db.rpc("set_cod_blocked", { p_blocked: false, p_phone: contact_phone }));

    const o = ok(await servidor.from("orders").select("number, total_cents, itbis_cents").eq("id", vendido).single());
    const ganancia = o.total_cents - o.itbis_cents - 3 * 4000 - 5000 - 900;
    const r = await reporte();
    expect(r.totales).toMatchObject({ pedidos: 1, total: o.total_cents, itbis: o.itbis_cents, costo: 12000, envio: 5000, comision: 900, ganancia, gasto_devueltos: 7000, despachados: 2, rechazados: 1 });
    expect(r.pedidos).toMatchObject([{ numero: o.number, ganancia, comision: 900 }]);
    expect(r.productos).toMatchObject([{ sku: `${marca}-normal`, unidades: 3, total: 3 * 11800, margen: 3 * 10000 - 12000 }]);
    for (const g of [r.zonas, r.clientes]) expect([g.reduce((s, x) => s + x.total, 0), g.reduce((s, x) => s + x.ganancia, 0)]).toEqual([o.total_cents, ganancia]);
    // El tablero cuenta lo mismo: por hora si es un solo día, y el rechazado no aparece en ningún corte.
    const siguiente = new Date(Date.parse(dia) + 86_400_000).toISOString().slice(0, 10);
    const tablero = async (p_from: string, p_to: string, p_prev_from: string, p_prev_to: string) => ok(await u.admin.db.rpc("sales_dashboard", { p_from, p_to, p_prev_from, p_prev_to })) as Record<string, Json>;
    const suyo = { pedidos: 1, total: o.total_cents, ganancia };
    const d = await tablero(dia, dia, siguiente, siguiente);
    expect(d).toMatchObject({ totales: r.totales, serie: [{ t: "23", ...suyo }], serie_anterior: [], anterior: { pedidos: 0, total: 0, ganancia: 0 }, productos: r.productos, categorias: [{ total: 3 * 11800 }], metodos: [{ pedidos: 1, total: o.total_cents }] });
    expect(d).not.toHaveProperty("pedidos");
    expect(await tablero(siguiente, siguiente, dia, dia)).toMatchObject({ totales: { pedidos: 0 }, serie: [], anterior: suyo, serie_anterior: [{ t: "23", ...suyo }] });
    expect(await tablero(dia, siguiente, "2020-01-01", "2020-01-02")).toMatchObject({ serie: [{ t: dia, ...suyo }] });
    await bien(u.admin.db.rpc("save_payment_fee", { p_payment: pago }));
    expect((await reporte()).totales.comision).toBe(0);
    const { rows } = await pg.query("select action, actor_id from audit_log where table_name = 'payment_fees' and row_id = $1 order by id", [pago]);
    expect(rows).toEqual([{ action: "insert", actor_id: u.admin.id }, { action: "delete", actor_id: u.admin.id }]);
  });
  it("el descuento se reparte por producto sin perder centavos", async () => {
    const id = await comprar("normal", 1);
    await avanzar(id, "confirmado");
    await pg.query("insert into order_items (order_id, product_name, variant_name, sku, quantity, unit_price_cents, price_rule, itbis_rate, itbis_cents, line_total_cents) values ($1, 'x', 'x', $2, 1, 3333, 'detalle', 0, 0, 3333), ($1, 'y', 'y', $3, 1, 3334, 'detalle', 0, 0, 3334)", [id, `${marca}-x`, `${marca}-y`]);
    await pg.query("update orders set subtotal_cents = 11800 + 6667, discount_cents = 1001, total_cents = 11800 + 6667 - 1001, shipping_cents = 0 where id = $1", [id]);
    await pg.query("update orders set created_at = '2020-02-29T12:00:00-04:00' where id = $1", [id]);
    const r = await reporte("2020-02-29", "2020-02-29");
    expect(r.productos).toHaveLength(3);
    expect(r.productos.reduce((s, x) => s + x.total, 0)).toBe(11800 + 6667 - 1001);
  });
  it("rechaza períodos imposibles o de más de un año", async () => {
    for (const [a, b] of [["2026-02-02", "2026-02-01"], ["2024-01-01", "2026-01-01"]]) expect(await falla(u.admin.db.rpc("sales_report", { p_from: a, p_to: b }))).toBe("periodo_no_valido");
    expect(await falla(u.admin.db.rpc("sales_dashboard", { p_from: "2026-01-01", p_to: "2026-01-02", p_prev_from: "2025-12-31", p_prev_to: "2025-12-30" }))).toBe("periodo_no_valido");
  });
  it("si el período termina hoy, el anterior se corta a esta misma hora", async () => {
    const id = await comprar("normal", 1);
    await avanzar(id, "confirmado");
    const { rows: [f] } = await pg.query("select (now() at time zone 'America/Santo_Domingo')::date::text as hoy, extract(epoch from (now() at time zone 'America/Santo_Domingo')::time)::int as segundos");
    const contar = async (desfase: number) => {
      await pg.query("update orders set created_at = (('2019-05-05'::timestamp + make_interval(secs => $2)) at time zone 'America/Santo_Domingo') where id = $1", [id, f.segundos + desfase]);
      return (ok(await u.admin.db.rpc("sales_dashboard", { p_from: f.hoy, p_to: f.hoy, p_prev_from: "2019-05-05", p_prev_to: "2019-05-05" })) as { anterior: { pedidos: number } }).anterior.pedidos;
    };
    expect([await contar(-1), await contar(120)]).toEqual([1, 0]);
  });
});
