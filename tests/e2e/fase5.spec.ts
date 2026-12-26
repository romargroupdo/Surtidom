/** Cierre: reportes, app instalable, modo sin conexión y encabezados de seguridad. */
import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { leerCsv } from "../../src/lib/csv";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1", marca = `P5${randomUUID().slice(0, 6)}`.toUpperCase();
const personas: string[] = [], pedidos: string[] = [], productos: string[] = [];
const ok = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const conPg = async <T>(f: (pg: Client) => Promise<T>) => {
  const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });
  await pg.connect();
  try { return await f(pg); } finally { await pg.end(); }
};

test.beforeEach(async () => { await servidor.from("rate_limits").delete().eq("action", "entrar_ip"); });
test.afterAll(() => conPg(async (pg) => {
  await pg.query("delete from inventory_movements where variant_id in (select id from product_variants where product_id = any($1))", [productos]);
  await pg.query("delete from orders where id = any($1)", [pedidos]);
  await pg.query("delete from inventory_levels where variant_id in (select id from product_variants where product_id = any($1))", [productos]);
  await pg.query("delete from products where id = any($1)", [productos]);
  await pg.query("begin");
  await pg.query("set local session_replication_role = replica"); // permite retirar al admin de prueba
  await pg.query("delete from staff_members where user_id = any($1)", [personas]);
  await pg.query("commit");
  await pg.query("delete from auth.users where id = any($1)", [personas]);
}));

async function equipo(rol: string) {
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const { data, error } = await servidor.auth.admin.createUser({ email, password: CLAVE, email_confirm: true, user_metadata: { full_name: "Rita Reporte", phone: `829${randomInt(1_000_000, 9_999_999)}` } });
  if (error) throw error;
  personas.push(data.user.id);
  ok(await servidor.from("staff_members").insert({ user_id: data.user.id, role: rol }).select());
  return email;
}
async function entrar(page: Page, email: string, volver: string) {
  await page.goto(`/entrar?volver=${volver}`);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => u.pathname === volver);
}
/** Pedido ya entregado: 2 unidades a RD$ 118.00 con costo de RD$ 40.00 cada una. */
async function vender() {
  const uno = async (t: string, c: string) => ok(await servidor.from(t).select(c).limit(1).single()) as unknown as Record<string, string>;
  const [seller, cat] = await Promise.all([uno("sellers", "id"), uno("categories", "id")]);
  // Una zona de los ejemplos: otras pruebas crean y borran zonas a la vez.
  const area = ok(await servidor.from("shipping_zone_areas").select("municipality_code, sector, shipping_zones!inner(is_example, is_active)").eq("shipping_zones.is_example", true).eq("shipping_zones.is_active", true).order("municipality_code").limit(1).single());
  const almacen = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  const p = ok(await servidor.from("products").insert({ seller_id: seller.id, category_id: cat.id, name: `${marca} Cable`, slug: marca.toLowerCase(), is_active: true }).select("id").single()).id;
  productos.push(p);
  const v = ok(await servidor.from("product_variants").insert({ product_id: p, sku: marca, price_cents: 11800 }).select("id").single()).id;
  ok(await servidor.from("variant_costs").insert({ variant_id: v, cost_cents: 4000 }).select());
  ok(await servidor.from("inventory_levels").insert({ warehouse_id: almacen, variant_id: v, on_hand: 5 }).select());
  const items = [{ variant_id: v, quantity: 2 }], phone = `829${randomInt(1_000_000, 9_999_999)}`, sector = area.sector ?? "Centro";
  const q = ok(await servidor.rpc("checkout_quote", { p_items: items, p_municipality: area.municipality_code, p_sector: sector, p_phone: phone })) as { total_cents: number };
  const d = ok(await servidor.rpc("create_order", { p: { key: randomUUID(), user_id: null, guest_token_hash: "hash", items, name: "Ana", phone, municipality: area.municipality_code, sector, street: "Calle 1", house_number: "1", reference: "Parque", method: "transferencia", coupon: null, expected_total: q.total_cents } })) as { id: string };
  pedidos.push(d.id);
  await conPg(async (pg) => {
    await pg.query("update payments set status = 'aprobado', approved_at = now() where order_id = $1", [d.id]);
    for (const s of ["confirmado", "preparando", "despachado", "en_camino", "entregado"]) await pg.query("update orders set status = $2 where id = $1", [d.id, s]);
  });
  return ok(await servidor.from("orders").select("number, total_cents, itbis_cents").eq("id", d.id).single());
}
const pesos = (c: number) => `RD$\u00a0${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

test("reportes: ganancia con comisión, período, CSV y acceso solo del administrador", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  const o = await vender();
  await entrar(page, await equipo("admin"), "/admin");

  await page.goto(`/admin/pedidos/${o.number}`);
  await page.getByLabel(/Comisión por cobrar/).fill("9.50");
  await page.getByRole("button", { name: "Guardar comisión" }).click();
  await expect(page.getByText("Comisión guardada.")).toBeVisible();
  const ganancia = o.total_cents - o.itbis_cents - 8000 - 950;
  await expect(page.locator("dl").getByText(pesos(ganancia), { exact: true })).toBeVisible();

  await page.goto("/admin/reportes");
  const fila = page.getByRole("listitem").filter({ hasText: o.number });
  await expect(fila).toContainText(`Ganancia: ${pesos(ganancia)}`);
  await expect(page.getByRole("listitem").filter({ hasText: `${marca} Cable` })).toContainText("2 unidades");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  const [archivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exportar CSV, ganancia por pedido" }).click()]);
  expect(archivo.suggestedFilename()).toMatch(/^surtidom-pedidos-.*\.csv$/);
  const [titulos, ...filas] = leerCsv(await readFile((await archivo.path())!, "utf8"));
  const mia = filas.find((f) => f[0] === o.number)!;
  expect([mia[titulos.indexOf("comisiones")], mia[titulos.indexOf("ganancia")]].map(Number)).toEqual([9.5, ganancia / 100]);

  // Tablero del Resumen: mismos montos, gráfico con teclado, período y sin desborde en el celular.
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Productos más vendidos" })).toBeVisible();
  const grafico = page.getByRole("slider", { name: /Ventas por tramo/ });
  await expect(grafico).toHaveAttribute("aria-valuenow", "30");
  await grafico.press("ArrowLeft");
  await expect(grafico).toHaveAttribute("aria-valuenow", "29");
  await page.getByRole("button", { name: "Ganancia", exact: true }).click();
  await expect(page.getByRole("slider", { name: /Ganancia por tramo/ })).toBeVisible();
  await page.getByRole("button", { name: "Margen", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Hoy", exact: true }).click();
  await expect(page).toHaveURL(/desde=/);
  await expect(page.getByRole("link", { name: "Hoy", exact: true })).toHaveAttribute("aria-current", "true");
  await page.goto("/admin?desde=2021-01-01&hasta=2021-01-31");
  await expect(page.getByText("Todavía no hay ventas en este período")).toBeVisible();
  await page.goto("/admin/reportes");

  await page.getByLabel("Desde").fill("2021-01-01");
  await page.getByLabel("Hasta").fill("2021-01-31");
  await page.getByRole("button", { name: "Ver período" }).click();
  await expect(page.getByText("No hay ventas en este período")).toBeVisible();
  await page.goto("/admin/reportes?desde=2026-02-01&hasta=2026-01-01");
  await expect(page.getByText(/La fecha final va después/)).toBeVisible();
  expect(errores).toEqual([]);

  // El encargado y el visitante no llegan ni por la dirección directa.
  const otro = await browser.newContext(), p2 = await otro.newPage();
  expect((await otro.request.get("/admin/reportes/pedidos", { maxRedirects: 0 })).status()).toBe(307);
  await entrar(p2, await equipo("almacen"), "/admin");
  await expect(p2.getByText("Pedidos por atender")).toBeVisible();
  await expect(p2.getByText("Cómo va el negocio")).toHaveCount(0);
  for (const r of ["/admin/reportes", "/admin/reportes/pedidos"]) expect(await (await otro.request.get(r)).text(), r).not.toContain(o.number);
  expect((await otro.request.get("/admin/reportes/pedidos")).status()).toBe(404);
  await otro.close();
});

test("app instalable: iconos correctos y página propia cuando no hay internet", async ({ page, context, request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json() as { icons: { src: string; sizes: string; purpose?: string }[]; shortcuts: { url: string }[] };
  expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const i of m.icons.filter((x) => x.src.endsWith(".png"))) {
    const png = await (await request.get(i.src)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(i.sizes);
  }
  for (const s of m.shortcuts) expect((await request.get(s.url)).status(), s.url).toBe(200);

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. Revisa tu internet.")).toBeVisible();
  await page.goto("/categorias").catch(() => null);
  await expect(page.getByRole("heading", { name: "No tienes conexión" })).toBeVisible();
  // En el teléfono solo queda esa página: ni precios, ni pedidos, ni datos de cuentas.
  expect(await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat())).toEqual(["/sin-conexion.html"]);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible(); // vuelve sola
});

test("ofrece instalar en Cuenta aunque el navegador avise antes", async ({ page }) => {
  await entrar(page, await equipo("repartidor"), "/cuenta");
  await expect(page.getByRole("heading", { name: "Instala surtidom" })).toHaveCount(0);
  await page.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); Object.assign(e, { prompt: async () => { document.title = "invitado"; } }); window.dispatchEvent(e); });
  await page.getByRole("button", { name: "Instalar" }).click();
  await expect(page).toHaveTitle("invitado");
  await expect(page.getByRole("heading", { name: "Instala surtidom" })).toHaveCount(0);
});

test("la política de contenido bloquea código, envíos y marcos de otros sitios", async ({ page, request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toMatch(/default-src 'self'.*object-src 'none'.*frame-ancestors 'none'/);
  expect(h["content-security-policy"]).not.toContain("unsafe-eval");
  expect(h["x-powered-by"]).toBeUndefined();
  await page.goto("/");
  const bloqueos = await page.evaluate(async () => {
    const vistos: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) => vistos.push(e.effectiveDirective));
    const s = document.createElement("script"); s.src = "https://otro.example/x.js"; document.head.append(s);
    await fetch("https://otro.example/robo").catch(() => null);
    await new Promise((r) => setTimeout(r, 300));
    return vistos.sort();
  });
  expect(bloqueos).toEqual(["connect-src", "script-src-elem"]);
});
