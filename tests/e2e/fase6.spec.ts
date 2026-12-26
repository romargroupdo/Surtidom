/** Envíos con Juyendo, contra una imitación local de su API (juyendo-falso.mjs). */
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1", marca = `P6${randomUUID().slice(0, 6)}`.toUpperCase();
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
/** Pedido confirmado y pagado por transferencia: 2 unidades a RD$ 118.00. */
async function vender() {
  const sku = `${marca}-${randomUUID().slice(0, 4)}`.toUpperCase();
  const uno = async (t: string, c: string) => ok(await servidor.from(t).select(c).limit(1).single()) as unknown as Record<string, string>;
  const [seller, cat] = await Promise.all([uno("sellers", "id"), uno("categories", "id")]);
  // Una zona de los ejemplos: otras pruebas crean y borran zonas a la vez.
  const area = ok(await servidor.from("shipping_zone_areas").select("municipality_code, sector, shipping_zones!inner(is_example, is_active)").eq("shipping_zones.is_example", true).eq("shipping_zones.is_active", true).order("municipality_code").limit(1).single());
  const almacen = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  const p = ok(await servidor.from("products").insert({ seller_id: seller.id, category_id: cat.id, name: `${marca} Cable`, slug: sku.toLowerCase(), is_active: true }).select("id").single()).id;
  productos.push(p);
  const v = ok(await servidor.from("product_variants").insert({ product_id: p, sku, price_cents: 11800 }).select("id").single()).id;
  ok(await servidor.from("variant_costs").insert({ variant_id: v, cost_cents: 4000 }).select());
  ok(await servidor.from("inventory_levels").insert({ warehouse_id: almacen, variant_id: v, on_hand: 5 }).select());
  const items = [{ variant_id: v, quantity: 2 }], phone = `829${randomInt(1_000_000, 9_999_999)}`, sector = area.sector ?? "Centro";
  const q = ok(await servidor.rpc("checkout_quote", { p_items: items, p_municipality: area.municipality_code, p_sector: sector, p_phone: phone })) as { total_cents: number };
  const d = ok(await servidor.rpc("create_order", { p: { key: randomUUID(), user_id: null, guest_token_hash: "hash", items, name: "Ana", phone, municipality: area.municipality_code, sector, street: "Calle 1", house_number: "1", reference: "Parque", method: "transferencia", coupon: null, expected_total: q.total_cents } })) as { id: string };
  pedidos.push(d.id);
  await conPg(async (pg) => {
    await pg.query("update payments set status = 'aprobado', approved_at = now() where order_id = $1", [d.id]);
    await pg.query("update orders set status = 'confirmado' where id = $1", [d.id]);
  });
  return ok(await servidor.from("orders").select("id, number, warehouse_id").eq("id", d.id).single());
}
const API = "http://127.0.0.1:3199", TOKEN = { Authorization: "Bearer jy_test_e2e" };
const avisar = (page: Page, tipo: string, datos: object, secreto = "whsec_e2e") => {
  const cuerpo = JSON.stringify({ id: `evt_${randomUUID()}`, tipo, creado_en: new Date().toISOString(), datos }), t = Math.floor(Date.now() / 1000);
  return page.request.post("/api/juyendo", { headers: { "Content-Type": "application/json", "Juyendo-Firma": `t=${t},v1=${createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex")}` }, data: cuerpo });
};
const mover = async (page: Page, codigo: string, estado: string) => (await (await page.request.post(`${API}/shipments/${codigo}/simulate`, { headers: TOKEN, data: { estado } })).json() as { datos: object }).datos;
async function llenar(page: Page, cedula: string) {
  await page.getByLabel("Cédula o pasaporte de quien recibe").fill(cedula);
  await page.getByLabel("Ubicación de la entrega", { exact: true }).fill("https://www.google.com/maps?q=19.2221,-70.5296");
  for (const [k, v] of [["Peso (kg)", "1.5"], ["Largo (cm)", "30"], ["Ancho (cm)", "20"], ["Alto (cm)", "10"]]) await page.getByLabel(k).fill(v);
}

test("Juyendo: punto de recogida, costo, envío, etiqueta, avisos, cancelación y respuesta perdida", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const [a, b, c] = [await vender(), await vender(), await vender()];
  const almacen = ok(await servidor.from("warehouses").select("name").eq("id", a.warehouse_id).single()).name;
  const previo = (await servidor.from("juyendo_pickups").select("*").eq("warehouse_id", a.warehouse_id).maybeSingle()).data;
  await servidor.from("juyendo_pickups").delete().eq("warehouse_id", a.warehouse_id);
  try {
    if (!process.env.CAPTURAS) await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }));
    const correo = await equipo("admin"), nombreAdmin = `Admin ${randomUUID().slice(0, 8)}`;
    ok(await servidor.from("profiles").update({ full_name: nombreAdmin, phone: "8095550000" }).eq("id", personas.at(-1)!).select("id"));
    await entrar(page, correo, "/admin");
    await page.goto(`/admin/pedidos/${a.number}`);
    await page.getByRole("link", { name: "Poner punto de recogida" }).click();
    await expect(page.getByText("RD$\u00a01,500.50")).toBeVisible();
    await expect(page.getByText("http://localhost:3000/api/juyendo")).toBeVisible();
    const punto = page.locator("section").filter({ hasText: `Punto de recogida: ${almacen}` });
    // Elegir un administrador trae su teléfono; tocar el mapa pone el pin.
    await punto.getByLabel("Quién entrega el paquete").click();
    await punto.getByRole("option", { name: nombreAdmin }).click();
    await expect(punto.getByLabel("Teléfono", { exact: true })).toHaveValue("8095550000");
    const mapa = punto.getByRole("group", { name: "Mapa: Ubicación" }), donde = punto.getByLabel("Ubicación", { exact: true });
    await expect(mapa.getByRole("button", { name: "Acercar" })).toBeVisible();
    expect((await mapa.getByRole("button", { name: "Acercar" }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await mapa.click({ position: { x: 150, y: 120 } });
    await expect(donde).toHaveValue(/^18\.\d{6}, -69\.\d{6}$/);
    await expect(mapa.locator(".leaflet-marker-icon")).toHaveCount(1);
    const primero = await donde.inputValue(), caja = (await mapa.locator(".leaflet-marker-icon").boundingBox())!;
    await page.mouse.move(caja.x + 22, caja.y + 20); await page.mouse.down(); await page.mouse.move(caja.x + 70, caja.y + 50, { steps: 6 }); await page.mouse.up();
    await expect(donde).not.toHaveValue(primero);
    for (const [k, v] of [["Su cédula o pasaporte", "402-1234567-8"], ["Dirección", "Calle de prueba 1"]]) await punto.getByLabel(k, { exact: true }).fill(v);
    await punto.getByRole("button", { name: "Guardar" }).click();
    await expect(punto.getByText("Punto de recogida guardado.")).toBeVisible();

    if (process.env.CAPTURAS) {
      await page.waitForTimeout(2000);
      await punto.screenshot({ path: `${process.env.CAPTURAS}/juy3.png` });
      await page.setViewportSize({ width: 1280, height: 900 }); await page.reload(); await page.waitForTimeout(3000);
      await punto.screenshot({ path: `${process.env.CAPTURAS}/juy4.png` });
      await page.setViewportSize({ width: 360, height: 740 });
    }

    // Crear: error de cédula, corrección, costo y envío.
    await page.goto(`/admin/pedidos/${a.number}`);
    await page.getByRole("button", { name: "Calcular costo" }).click();
    await expect(page.getByText(/La cédula lleva 11 dígitos/)).toBeVisible();
    await llenar(page, "000-0000000-0");
    await page.getByRole("button", { name: "Calcular costo" }).click();
    await expect(page.getByText("RD$\u00a0297.78")).toBeVisible();
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/juy1.png`, fullPage: true, timeout: 20_000 });
    await page.getByRole("button", { name: "Crear envío de prueba" }).click();
    await expect(page.getByText("Juyendo pide corregir: La cédula no es válida.")).toBeVisible();
    await page.getByLabel("Cédula o pasaporte de quien recibe").fill("402-1234567-8");
    await page.getByRole("button", { name: "Calcular costo" }).click();
    await page.getByRole("button", { name: "Crear envío de prueba" }).click();
    const codigo = (await page.getByText(/^EN\d{9}T$/).textContent())!;
    await expect(page.getByLabel("Número de guía")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/juy2.png`, fullPage: true });
    const enviado = (await (await page.request.get(`${API}/registro`)).json() as { referencia_externa: string; destinatario: object; paquete: object }[]).findLast((x) => x.referencia_externa === a.number)!;
    expect(enviado).toMatchObject({ destinatario: { cedula: "40212345678", lat: 19.2221, lng: -70.5296 }, paquete: { peso_kg: 1.5, articulos: [{ valor: 236 }] } });
    const etiqueta = await page.request.get(`/admin/pedidos/${a.number}/etiqueta-juyendo`);
    expect([etiqueta.headers()["content-type"], (await etiqueta.text()).slice(0, 4)]).toEqual(["application/pdf", "%PDF"]);
    const otro = await browser.newContext();
    expect((await otro.request.get(`/admin/pedidos/${a.number}/etiqueta-juyendo`, { maxRedirects: 0 })).status()).toBe(307);
    await otro.close();
    expect(JSON.stringify((await servidor.from("juyendo_shipments").select("*").eq("order_id", a.id)).data)).not.toContain("40212345678");

    // Avisos: sin firma buena no pasa nada.
    const estado = async () => ok(await servidor.from("orders").select("status").eq("id", a.id).single()).status;
    const entregado = await mover(page, codigo, "entregado");
    expect((await avisar(page, "envio.estado_actualizado", { envio: entregado }, "otro")).status()).toBe(400);
    expect(await estado()).toBe("confirmado");
    expect((await avisar(page, "envio.estado_actualizado", { envio: await mover(page, codigo, "recogido") })).status()).toBe(200);
    expect(await estado()).toBe("despachado");
    await mover(page, codigo, "en_ruta_entrega");
    await page.reload();
    await page.getByRole("button", { name: "Actualizar estado" }).click();
    await expect(page.getByText("Estado al día: en_ruta_entrega.")).toBeVisible();
    expect(await estado()).toBe("en_camino");
    expect((await avisar(page, "envio.estado_actualizado", { envio: await mover(page, codigo, "entregado") })).status()).toBe(200);
    expect(await estado()).toBe("entregado");
    expect((await avisar(page, "ping", { mensaje: "hola" })).status()).toBe(200);

    // Cancelar deja el pedido abierto.
    await page.goto(`/admin/pedidos/${b.number}`);
    await llenar(page, "402-1234567-8");
    await page.getByRole("button", { name: "Calcular costo" }).click();
    await page.getByRole("button", { name: "Crear envío de prueba" }).click();
    await page.getByRole("button", { name: "Cancelar envío en Juyendo" }).click();
    await expect(page.getByText(/Cancelar ahora es gratis/)).toBeVisible();
    await page.locator("form").filter({ hasText: "Cancelar ahora es gratis" }).getByLabel("Motivo").fill("Ya no lo quiere");
    await page.getByRole("button", { name: "Sí, cancelar el envío" }).click();
    await expect(page.getByText(/se canceló\./)).toBeVisible();
    await expect(page.getByRole("button", { name: "Calcular costo" })).toBeVisible();

    // La respuesta se pierde después de crearlo: se recupera el mismo envío.
    await page.goto(`/admin/pedidos/${c.number}`);
    await llenar(page, "999-9999999-9");
    await page.getByRole("button", { name: "Calcular costo" }).click();
    await page.getByRole("button", { name: "Crear envío de prueba" }).click();
    await page.getByRole("button", { name: "Comprobar" }).click();
    await expect(page.getByText(/^EN\d{9}T$/)).toBeVisible();
    expect(ok(await servidor.from("juyendo_shipments").select("state").eq("order_id", c.id))).toEqual([{ state: "confirmado" }]);
    expect(errores).toEqual([]);
  } finally {
    await servidor.from("juyendo_pickups").delete().eq("warehouse_id", a.warehouse_id);
    if (previo) await servidor.from("juyendo_pickups").insert(previo);
  }
});
