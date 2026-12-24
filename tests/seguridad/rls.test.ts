/** Prueba la seguridad por la misma API que usa el navegador. Solo corre contra Supabase local. */
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/types";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");

type Db = SupabaseClient<Database>;
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const nuevo = (clave: string): Db => createClient<Database>(URL_API, clave, opciones);
const publica = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const servidor = nuevo(process.env.SUPABASE_SECRET_KEY!);
const visitante = nuevo(publica);
const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });

const marca = randomUUID().slice(0, 8);
const usuarios: Record<string, { id: string; db: Db }> = {};
const ids = { producto: "", variante: "", negocioA: "", negocioB: "", pedido: "", item: "", almacen: "" };

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
async function crear(nombre: string) {
  const email = `${nombre}-${marca}@prueba.test`;
  const password = randomUUID();
  const db = nuevo(publica);
  // Intenta colarse como admin desde los datos del registro.
  const r = await db.auth.signUp({ email, password, options: { data: { full_name: nombre, phone: "8095550000", role: "admin" } } });
  if (r.error) throw r.error;
  usuarios[nombre] = { id: r.data.user!.id, db };
}
const negocio = (user_id: string) => ({
  user_id, name: "Negocio", tax_id: "131000001", phone: "8095550000", address: "Calle Prueba 1", business_type: "Colmado",
});
const nuevoPedido = (user_id: string) => ({
  idempotency_key: randomUUID(), user_id, status: "recibido" as const, contact_name: "Ana", contact_phone: "8095550000",
  province_code: "DO0801", municipality_code: "DO080101", sector: "Centro", street: "Calle 1", house_number: "1", reference: "Frente al parque",
  shipping_method: "motorista" as const, warehouse_id: ids.almacen, subtotal_cents: 20000, shipping_cents: 0, itbis_cents: 3051, total_cents: 20000,
});

beforeAll(async () => {
  await pg.connect();
  await Promise.all(["persona", "otra", "negocioA", "negocioB", "pendiente", "admin", "almacen", "repartidor", "repartidor2"].map(crear));
  const u = (n: string) => usuarios[n].id;
  ids.almacen = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  ok(await servidor.from("staff_members").insert([
    { user_id: u("admin"), role: "admin" }, { user_id: u("almacen"), role: "almacen" },
    { user_id: u("repartidor"), role: "repartidor" }, { user_id: u("repartidor2"), role: "repartidor" },
  ]).select());

  const seller = ok(await servidor.from("sellers").select("id").single()).id;
  const categoria = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
  ids.producto = ok(await servidor.from("products").insert({ seller_id: seller, category_id: categoria, name: `Cable ${marca}`, slug: `cable-${marca}`, is_active: true }).select("id").single()).id;
  ids.variante = ok(await servidor.from("product_variants").insert({ product_id: ids.producto, sku: `SKU-${marca}`, price_cents: 20000 }).select("id").single()).id;
  ok(await servidor.from("variant_costs").insert({ variant_id: ids.variante, cost_cents: 7000 }).select());
  ok(await servidor.from("wholesale_rules").insert({ product_id: ids.producto, min_quantity: 6 }).select());
  ok(await servidor.from("price_tiers").insert([
    { variant_id: ids.variante, min_quantity: 6, max_quantity: 23, price_cents: 15000 },
    { variant_id: ids.variante, min_quantity: 24, max_quantity: null, price_cents: 13500 },
  ]).select());

  for (const n of ["negocioA", "negocioB", "pendiente"]) {
    const { error } = await usuarios[n].db.from("businesses").insert(negocio(u(n)));
    if (error) throw error;
  }
  for (const n of ["negocioA", "negocioB"] as const) {
    ids[n] = ok(await servidor.from("businesses").select("id").eq("user_id", u(n)).single()).id;
    const { error } = await usuarios.admin.db.rpc("review_business", { p_business: ids[n], p_status: "aprobado" });
    if (error) throw error;
  }
  ok(await servidor.from("business_prices").insert({ business_id: ids.negocioA, variant_id: ids.variante, price_cents: 12000 }).select());

  ids.pedido = ok(await servidor.from("orders").insert({ ...nuevoPedido(u("persona")), courier_id: u("repartidor") }).select("id").single()).id;
  ids.item = ok(await servidor.from("order_items").insert({
    order_id: ids.pedido, variant_id: ids.variante, product_name: "Cable", variant_name: "Única", sku: "X", quantity: 1,
    unit_price_cents: 20000, price_rule: "detalle", itbis_rate: 0.18, itbis_cents: 3051, line_total_cents: 20000,
  }).select("id").single()).id;
  ok(await servidor.from("order_item_costs").insert({ order_item_id: ids.item, unit_cost_cents: 7000 }).select());
  ok(await servidor.from("payments").insert({ order_id: ids.pedido, method_code: "contra_entrega", amount_cents: 20000 }).select());
});

afterAll(async () => {
  // Borra solo lo creado por esta corrida. El registro de cambios es permanente a propósito.
  const lista = Object.values(usuarios).map((x) => x.id);
  await pg.query("delete from public.orders where user_id = any($1)", [lista]);
  await pg.query("delete from public.inventory_levels where variant_id = $1", [ids.variante || null]);
  await pg.query("delete from public.products where id = $1", [ids.producto || null]);
  await pg.query("begin");
  await pg.query("set local session_replication_role = replica"); // permite retirar al admin de prueba
  await pg.query("delete from public.staff_members where user_id = any($1)", [lista]);
  await pg.query("commit");
  await pg.query("delete from auth.users where id = any($1)", [lista]);
  await pg.end();
});

const filas = async (consulta: PromiseLike<{ data: unknown[] | null; error: { code?: string } | null }>) => {
  const { data, error } = await consulta;
  if (error && error.code !== "42501") throw error; // solo se acepta "permiso denegado"
  return data?.length ?? 0;
};

describe("estructura", () => {
  it("todas las tablas públicas tienen RLS", async () => {
    const r = await pg.query("select count(*)::int total, count(*) filter (where not c.relrowsecurity)::int sin_rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p')");
    expect(r.rows[0]).toEqual({ total: 48, sin_rls: 0 });
  });
  it("el visitante solo puede leer las tablas públicas previstas y no escribe en ninguna", async () => {
    const r = await pg.query("select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'");
    expect(new Set(r.rows.map((x) => x.privilege_type))).toEqual(new Set(["SELECT"]));
    expect(r.rows.map((x) => x.table_name).sort()).toEqual([
      "banners", "brands", "bundle_items", "categories", "help_pages", "municipalities", "payment_methods", "product_images",
      "product_variants", "products", "provinces", "sellers", "shipping_zone_areas", "shipping_zones", "store_settings",
    ]);
  });
  it("cada rol del navegador solo ejecuta las funciones previstas, también las que se creen después", async () => {
    const permitidas = async (rol: string, esquema: string) => (await pg.query(
      "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $2 and has_function_privilege($1, p.oid, 'execute') order by 1", [rol, esquema])).rows.map((x) => x.proname);
    const visitante = ["buscar_productos", "quote_cart", "tarjetas_por_id", "variantes_publicas"];
    const ayudantes = ["approved_business_id", "can_read_order", "is_admin", "is_operator", "owns_or_operates_order", "staff_role"];
    expect(await permitidas("anon", "public")).toEqual(visitante);
    expect(await permitidas("authenticated", "public")).toEqual([...visitante, "precios_mayor_desde", "review_business",
      // Operación: cada una comprueba el rol adentro (ver operacion.test.ts)
      "adjust_stock", "advance_transfer", "assign_courier", "change_warehouse", "create_return", "create_transfer", "deliver_order", "fail_delivery", "inventory_search", "mark_refunded",
      "panel_summary", "review_payment", "review_return", "sales_report", "save_payment_fee", "save_product", "save_shipment", "save_zone", "set_cod_blocked", "set_min_stock", "set_order_status"].sort());
    expect(await permitidas("anon", "private")).toEqual(ayudantes);
    await pg.query("begin");
    await pg.query("create function public.zz_nueva() returns int language sql as 'select 1'");
    expect(await permitidas("anon", "public")).toEqual(visitante);
    await pg.query("rollback");
  });
  it("carga 32 provincias y 155 municipios", async () => {
    const r = await pg.query("select (select count(*)::int from provinces) p, (select count(*)::int from municipalities) m");
    expect(r.rows[0]).toEqual({ p: 32, m: 155 });
  });
});

describe("precios al por mayor y costos", () => {
  const privadas = ["price_tiers", "wholesale_rules", "business_prices", "variant_costs"] as const;
  it("el visitante ve el precio al detalle y nada más", async () => {
    const r = ok(await visitante.from("product_variants").select("price_cents").eq("id", ids.variante));
    expect(r).toEqual([{ price_cents: 20000 }]);
    for (const t of privadas) expect(await filas(visitante.from(t).select("*")), t).toBe(0);
  });
  it("tampoco los obtiene anidándolos en la consulta del producto", async () => {
    for (const t of ["price_tiers", "variant_costs", "business_prices"]) {
      const { data, error } = await visitante.from("products").select(`name, product_variants(sku, ${t}(*))`).eq("id", ids.producto);
      expect(data, t).toBeNull();
      expect((error as { code: string } | null)?.code, t).toBe("42501");
    }
  });
  it.each(["persona", "pendiente"])("%s no los ve", async (n) => {
    for (const t of privadas) expect(await filas(usuarios[n].db.from(t).select("*")), t).toBe(0);
  });
  it("un negocio aprobado ve escalas y solo su precio especial, nunca costos", async () => {
    const [a, b] = [usuarios.negocioA.db, usuarios.negocioB.db];
    expect(await filas(b.from("price_tiers").select("*").eq("variant_id", ids.variante))).toBe(2);
    expect(await filas(a.from("business_prices").select("*"))).toBe(1);
    expect(await filas(b.from("business_prices").select("*"))).toBe(0);
    for (const db of [a, b]) expect(await filas(db.from("variant_costs").select("*"))).toBe(0);
  });
  it("almacén no ve costos; el administrador sí", async () => {
    for (const t of ["variant_costs", "order_item_costs", "payments"] as const) {
      expect(await filas(usuarios.almacen.db.from(t).select("*")), t).toBe(0);
      expect(await filas(usuarios.admin.db.from(t).select("*")), t).toBeGreaterThan(0);
    }
  });
  it("los ajustes privados no llegan al visitante", async () => {
    const claves = ok(await visitante.from("store_settings").select("key")).map((x) => x.key);
    expect(claves).toContain("whatsapp");
    expect(claves).not.toContain("cuentas_bancarias");
    expect(claves).not.toContain("minimo_mayor_centavos");
  });
});

describe("permisos y negocios", () => {
  it("el registro no concede roles y nadie se asigna uno", async () => {
    const { id, db } = usuarios.persona;
    expect(await filas(db.from("staff_members").select("*"))).toBe(0);
    expect((await db.from("staff_members").insert({ user_id: id, role: "admin" })).error?.code).toBe("42501");
  });
  it("un negocio no se aprueba solo", async () => {
    const { id, db } = usuarios.pendiente;
    expect((await db.from("businesses").update({ status: "aprobado" }).eq("user_id", id)).error?.code).toBe("42501");
    const suyo = ok(await db.from("businesses").select("id").single()).id;
    for (const n of ["pendiente", "almacen"]) {
      expect((await usuarios[n].db.rpc("review_business", { p_business: suyo, p_status: "aprobado" })).error?.code, n).toBe("42501");
    }
    expect((await usuarios.persona.db.from("businesses").insert({ ...negocio(usuarios.persona.id), status: "aprobado" })).error?.code).toBe("42501");
    expect(ok(await db.from("businesses").select("status").single()).status).toBe("pendiente");
  });
  it("un negocio aprobado no cambia su RNC por su cuenta", async () => {
    await usuarios.negocioB.db.from("businesses").update({ tax_id: "999999999" }).eq("user_id", usuarios.negocioB.id);
    expect(ok(await servidor.from("businesses").select("tax_id").eq("id", ids.negocioB).single()).tax_id).toBe("131000001");
  });
  it("suspender quita el acceso de inmediato; un rechazado vuelve a pendiente al corregir", async () => {
    const admin = usuarios.admin.db, b = usuarios.negocioB;
    expect((await admin.rpc("review_business", { p_business: ids.negocioB, p_status: "suspendido" })).error?.message).toContain("motivo");
    await admin.rpc("review_business", { p_business: ids.negocioB, p_status: "suspendido", p_note: "Prueba" });
    expect(await filas(b.db.from("price_tiers").select("*"))).toBe(0);
    await admin.rpc("review_business", { p_business: ids.negocioB, p_status: "rechazado", p_note: "Prueba" });
    ok(await b.db.from("businesses").update({ name: "Corregido" }).eq("user_id", b.id).select());
    expect(ok(await b.db.from("businesses").select("status, review_note").single())).toEqual({ status: "pendiente", review_note: null });
  });
  it("no se puede quitar al último administrador", async () => {
    await pg.query("begin");
    await pg.query("update public.staff_members set is_active = false where role = 'admin' and user_id <> $1", [usuarios.admin.id]);
    await expect(pg.query("delete from public.staff_members where user_id = $1", [usuarios.admin.id])).rejects.toThrow("al menos un administrador");
    await pg.query("rollback");
  });
});

describe("datos personales y pedidos", () => {
  it("cada quien ve solo su perfil y sus direcciones", async () => {
    const { id, db } = usuarios.persona;
    const dir = { user_id: id, province_code: "DO0801", municipality_code: "DO080101", sector: "Centro", street: "Calle 1", house_number: "1", reference: "Frente al parque", phone: "8095550000" };
    ok(await db.from("addresses").insert(dir).select());
    ok(await db.from("addresses").insert({ ...dir, label: "Trabajo", is_default: true }).select());
    expect(ok(await db.from("addresses").select("label").eq("is_default", true))).toEqual([{ label: "Trabajo" }]);
    expect((await db.from("addresses").insert({ ...dir, municipality_code: "DO040101" })).error?.code).toBe("23503");

    const otra = usuarios.otra.db;
    expect(await filas(otra.from("addresses").select("*"))).toBe(0);
    expect(await filas(otra.from("profiles").select("*"))).toBe(1);
    expect((await otra.from("addresses").insert(dir)).error?.code).toBe("42501");
  });
  it("el cliente no se desbloquea el pago al recibir", async () => {
    const { id, db } = usuarios.persona;
    expect((await db.from("profiles").update({ cod_blocked: false }).eq("id", id)).error?.code).toBe("42501");
  });
  it("un pedido solo lo leen su dueño, operación y su repartidor", async () => {
    const lee = async (db: Db) => [
      await filas(db.from("orders").select("*").eq("id", ids.pedido)),
      await filas(db.from("order_items").select("*").eq("order_id", ids.pedido)),
      await filas(db.from("order_status_history").select("*").eq("order_id", ids.pedido)),
    ];
    for (const n of ["persona", "admin", "almacen", "repartidor"]) expect(await lee(usuarios[n].db), n).toEqual([1, 1, 1]);
    for (const n of ["otra", "negocioA", "repartidor2"]) expect(await lee(usuarios[n].db), n).toEqual([0, 0, 0]);
    expect(await lee(visitante)).toEqual([0, 0, 0]);
    expect(await filas(usuarios.persona.db.from("order_item_costs").select("*"))).toBe(0);
  });
  it("el navegador no crea ni altera pedidos, pagos o existencia", async () => {
    const { id, db } = usuarios.persona;
    expect((await db.from("orders").insert(nuevoPedido(id))).error?.code).toBe("42501");
    expect((await db.from("orders").update({ total_cents: 1 }).eq("id", ids.pedido)).error?.code).toBe("42501");
    expect((await db.from("payments").update({ status: "aprobado" }).eq("order_id", ids.pedido)).error?.code).toBe("42501");
    expect((await usuarios.almacen.db.from("inventory_levels").insert({ warehouse_id: ids.almacen, variant_id: ids.variante, on_hand: 9 })).error?.code).toBe("42501");
  });
  it("los archivos privados no se listan, suben ni abren desde el navegador", async () => {
    const ruta = `prueba-${marca}.pdf`;
    const archivo = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    ok(await servidor.storage.from("comprobantes").upload(ruta, archivo));
    try {
      for (const db of [visitante, usuarios.otra.db]) {
        const c = db.storage.from("comprobantes");
        expect((await c.download(ruta)).error).not.toBeNull();
        expect((await c.createSignedUrl(ruta, 60)).error).not.toBeNull();
        expect((await c.upload(`x-${ruta}`, archivo)).error).not.toBeNull();
        expect((await c.list()).data ?? []).toEqual([]);
      }
      expect((await fetch(`${URL_API}/storage/v1/object/public/comprobantes/${ruta}`)).ok).toBe(false);
      const { signedUrl } = ok(await servidor.storage.from("comprobantes").createSignedUrl(ruta, 60));
      expect((await fetch(signedUrl)).ok).toBe(true);
    } finally {
      await servidor.storage.from("comprobantes").remove([ruta]);
    }
  });
});

describe("reglas de la base de datos", () => {
  it("la misma clave de pedido no crea dos pedidos", async () => {
    const p = nuevoPedido(usuarios.persona.id);
    const r = await Promise.all([servidor.from("orders").insert(p), servidor.from("orders").insert(p)]);
    expect(r.map((x) => x.error?.code ?? "ok").sort()).toEqual(["23505", "ok"]);
  });
  it("solo acepta cambios de estado válidos y registra cada uno", async () => {
    const id = ok(await servidor.from("orders").insert({ ...nuevoPedido(usuarios.persona.id), needs_transfer: true }).select("id").single()).id;
    const pasar = async (status: Database["public"]["Enums"]["order_status"]) => (await servidor.from("orders").update({ status }).eq("id", id)).error?.code ?? "ok";
    expect(await pasar("entregado")).toBe("23514");
    expect(await pasar("confirmado")).toBe("ok");
    expect(await pasar("preparando")).toBe("ok");
    expect(await pasar("despachado")).toBe("23514"); // falta el traslado
    await servidor.from("orders").update({ needs_transfer: false }).eq("id", id);
    expect(await pasar("despachado")).toBe("ok");
    expect(await pasar("cancelado")).toBe("23514");
    expect(ok(await servidor.from("order_status_history").select("to_status").eq("order_id", id).order("id")).map((x) => x.to_status))
      .toEqual(["recibido", "confirmado", "preparando", "despachado"]);
  });
  it("rechaza existencia negativa, sobrerreserva y escalas solapadas", async () => {
    const nivel = { warehouse_id: ids.almacen, variant_id: ids.variante };
    expect((await servidor.from("inventory_levels").insert({ ...nivel, on_hand: -1 })).error?.code).toBe("23514");
    expect((await servidor.from("inventory_levels").insert({ ...nivel, on_hand: 1, reserved: 2 })).error?.code).toBe("23514");
    expect((await servidor.from("price_tiers").insert({ variant_id: ids.variante, min_quantity: 23, max_quantity: 30, price_cents: 1 })).error?.code).toBe("23P01");
  });
  it("el registro de cambios guarda autor y no se altera", async () => {
    const admin = usuarios.admin;
    ok(await admin.db.from("product_variants").update({ price_cents: 21000 }).eq("id", ids.variante).select());
    const log = ok(await admin.db.from("audit_log").select("id, actor_id, before, after").eq("row_id", ids.variante).eq("action", "update").single());
    expect(log.actor_id).toBe(admin.id);
    expect([(log.before as { price_cents: number }).price_cents, (log.after as { price_cents: number }).price_cents]).toEqual([20000, 21000]);
    expect(await filas(usuarios.persona.db.from("audit_log").select("*"))).toBe(0);
    expect((await servidor.from("audit_log").delete().eq("id", log.id)).error?.code).toBe("42501");
    await expect(pg.query("delete from public.audit_log where id = $1", [log.id])).rejects.toThrow("no se edita");
  });
  it("el límite de intentos corta y solo lo usa el servidor", async () => {
    const args = { p_action: "prueba", p_key_hash: marca, p_max: 2, p_window_seconds: 60 };
    const r = [];
    for (let i = 0; i < 3; i++) r.push(ok(await servidor.rpc("hit_rate_limit", args).then((x) => ({ data: String(x.data), error: x.error }))));
    expect(r).toEqual(["true", "true", "false"]);
    expect((await visitante.rpc("hit_rate_limit", args)).error?.code).toBe("42501");
    await pg.query("delete from public.rate_limits where action = 'prueba'");
  });
});
