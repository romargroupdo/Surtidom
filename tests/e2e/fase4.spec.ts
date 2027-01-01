/** Operación completa en pantalla: cada persona con su sesión, a 360 px. */
import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
import sharp from "sharp";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1";
const marca = `P4${randomUUID().slice(0, 6)}`.toUpperCase();
const personas: string[] = [], pedidos: string[] = [];
let pg: Client;

test.use({ actionTimeout: 12_000 });
test.beforeAll(async () => {
  pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });
  await pg.connect();
});
test.beforeEach(async () => {
  await servidor.from("rate_limits").delete().in("action", ["entrar_ip", "rastreo_ip", "pedido_ip"]);
});
test.afterAll(async () => {
  const lista = async (sql: string, v: unknown[]) => (await pg.query(sql, v)).rows.map((r) => Object.values(r)[0] as string);
  const productos = await lista("select id from products where name like $1", [`${marca}%`]);
  const variantes = await lista("select id from product_variants where product_id = any($1)", [productos]);
  const entregas = await lista("select proof_path from shipments where order_id = any($1) and proof_path is not null", [pedidos]);
  const fotos = await lista("select storage_path from product_images where product_id = any($1)", [productos]);
  const pruebas = await lista("select x.storage_path from payment_proofs x join payments p on p.id = x.payment_id where p.order_id = any($1)", [pedidos]);
  if (entregas.length) await servidor.storage.from("entregas").remove(entregas);
  if (fotos.length) await servidor.storage.from("productos").remove(fotos);
  if (pruebas.length) await servidor.storage.from("comprobantes").remove(pruebas);
  await pg.query("delete from inventory_movements where variant_id = any($1)", [variantes]);
  await pg.query("delete from stock_transfers where order_id = any($1) or id in (select transfer_id from stock_transfer_items where variant_id = any($2))", [pedidos, variantes]);
  await pg.query("delete from orders where id = any($1)", [pedidos]);
  await pg.query("delete from inventory_levels where variant_id = any($1)", [variantes]);
  await pg.query("delete from products where id = any($1)", [productos]);
  await pg.query("delete from coupons where code like $1", [`${marca}%`]);
  await pg.query("delete from banners where title like $1", [`${marca}%`]);
  await pg.query("delete from shipping_zones where name like $1", [`${marca}%`]);
  await pg.query("begin");
  await pg.query("set local session_replication_role = replica"); // permite retirar al admin de prueba
  await pg.query("delete from staff_members where user_id = any($1)", [personas]);
  await pg.query("commit");
  await pg.query("delete from auth.users where id = any($1)", [personas]);
  await pg.end();
});

const ok = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const tel = () => `829${randomInt(1_000_000, 9_999_999)}`;
async function persona(nombre: string, rol?: string) {
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const { data, error } = await servidor.auth.admin.createUser({ email, password: CLAVE, email_confirm: true, user_metadata: { full_name: nombre, phone: tel() } });
  if (error) throw error;
  personas.push(data.user.id);
  if (rol) ok(await servidor.from("staff_members").insert({ user_id: data.user.id, role: rol }).select());
  return { id: data.user.id, email, nombre };
}
const errores: string[] = [];
/** Cada persona en su propio navegador, con errores de consola vigilados. */
async function sesion(browser: Browser, email: string, volver: string) {
  const c = await browser.newContext({ viewport: { width: 360, height: 740 }, baseURL: "http://localhost:3100", locale: "es-DO", hasTouch: true });
  const page = await c.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (e) => errores.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`${page.url()} ${m.text()} ${m.location().url}`));
  await page.goto(`/entrar?volver=${encodeURIComponent(volver)}`);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => u.pathname === volver);
  return page;
}
async function sinDesborde(page: Page) {
  const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(r[0], page.url()).toBeLessThanOrEqual(r[1]);
}
async function producto(nombre: string, existencia = 50) {
  const seller = ok(await servidor.from("sellers").select("id").limit(1).single()).id, cat = ok(await servidor.from("categories").select("id").eq("slug", "cables").single()).id;
  const p = ok(await servidor.from("products").insert({ seller_id: seller, category_id: cat, name: `${marca} ${nombre}`, slug: `${marca}-${nombre}`.toLowerCase(), is_active: true }).select("id").single()).id;
  const v = ok(await servidor.from("product_variants").insert({ product_id: p, sku: `${marca}-${nombre}`, price_cents: 11800 }).select("id").single()).id as string;
  ok(await servidor.from("variant_costs").insert({ variant_id: v, cost_cents: 4321 }).select());
  const w = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  ok(await servidor.from("inventory_levels").insert({ warehouse_id: w, variant_id: v, on_hand: existencia }).select());
  return v;
}
async function pedido(variante: string, user: string | null, method = "contra_entrega") {
  const phone = tel(), items = [{ variant_id: variante, quantity: 2 }];
  const q = ok(await servidor.rpc("checkout_quote", { p_user: user ?? undefined, p_items: items, p_municipality: "DO080101", p_sector: "Naco", p_phone: phone })) as { total_cents: number };
  const o = ok(await servidor.rpc("create_order", { p: { key: randomUUID(), user_id: user, guest_token_hash: user ? null : "hash", items, name: "Carla Compradora", phone, municipality: "DO080101", sector: "Naco", street: "Calle Secreta", house_number: "77", reference: "Portón verde", method, coupon: null, expected_total: q.total_cents } })) as { id: string };
  pedidos.push(o.id);
  return { id: o.id, phone, numero: ok(await servidor.from("orders").select("number").eq("id", o.id).single()).number as string };
}
const jpg = () => sharp({ create: { width: 1800, height: 1200, channels: 3, background: "#ffc800" } }).jpeg().toBuffer();
const si = (p: Page) => p.getByRole("button", { name: "Sí, continuar" }).click();

test("del pedido a la entrega: almacén, repartidor y cliente en tiempo real", async ({ browser }) => {
  test.setTimeout(120_000);
  const [cliente, almacen, reparto] = await Promise.all([persona("Carla Compradora"), persona("Alma Almacén", "almacen"), persona("Rafa Reparto", "repartidor")]);
  const o = await pedido(await producto("ruta"), cliente.id);
  const [pc, pa, pr] = await Promise.all([sesion(browser, cliente.email, `/pedidos/${o.numero}`), sesion(browser, almacen.email, "/admin/pedidos"), sesion(browser, reparto.email, "/reparto")]);
  await expect(pc.getByRole("heading", { name: "Seguimiento" })).toBeVisible();
  await pc.evaluate(() => { (window as unknown as { marca: number }).marca = 1; }); // se pierde si la página se recarga
  const actual = pc.locator('[aria-current="step"]');

  // El encargado ve el pedido, pero no costos ni ganancia
  await pa.getByRole("link", { name: new RegExp(o.numero) }).click();
  await expect(pa.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
  const html = await pa.content();
  for (const x of ["Ganancia", "4321", "43.21", "Lo que pagas tú"]) expect(html).not.toContain(x);
  await sinDesborde(pa);
  await pa.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(actual).toContainText("Confirmado", { timeout: 10_000 }); // llega solo, sin recargar
  await pa.getByRole("button", { name: "Empezar a preparar" }).click();
  await expect(pa.getByRole("button", { name: "Marcar despachado" })).toBeVisible();
  await pa.getByLabel("Repartidor").selectOption({ label: "Rafa Reparto" });
  await pa.getByRole("button", { name: "Guardar repartidor" }).click();
  await expect.poll(async () => (await servidor.from("orders").select("courier_id").eq("id", o.id).single()).data?.courier_id).toBe(reparto.id);
  await pa.getByLabel("Enlace de rastreo").fill("javascript:alert(1)");
  await pa.getByRole("button", { name: "Guardar envío" }).click();
  await expect(pa.getByText("El enlace de rastreo debe empezar con https://")).toBeVisible();
  await pa.getByLabel("Empresa de envío").fill("Mensajeros Prueba");
  await pa.getByLabel("Número de guía").fill("GUIA-77");
  await pa.getByLabel("Enlace de rastreo").fill("https://guia.example/77");
  await pa.getByRole("button", { name: "Guardar envío" }).click();
  await expect(pa.getByText("Envío guardado.")).toBeVisible();
  const wa = await pa.getByRole("link", { name: /Confirmar pedido/ }).getAttribute("href");
  expect(decodeURIComponent(wa!)).toContain(`/rastreo?pedido=${o.numero}`);

  await pa.goto(`/admin/pedidos/${o.numero}/hoja`);
  await expect(pa.getByText("Resumen de pedido, no es comprobante fiscal").first()).toBeVisible();
  await expect(pa.getByText("Calle Secreta 77, Naco").first()).toBeVisible();
  await sinDesborde(pa);
  await pa.emulateMedia({ media: "print" });
  await expect(pa.getByRole("button", { name: /Imprimir/ })).toBeHidden();
  await pa.emulateMedia({ media: "screen" });
  await pa.goto(`/admin/pedidos/${o.numero}`);
  await pa.getByRole("button", { name: "Marcar despachado" }).click();
  await expect(actual).toContainText("Despachado", { timeout: 10_000 });
  await expect(pc.getByRole("link", { name: "Rastrear en la empresa de envío" })).toHaveAttribute("href", "https://guia.example/77");

  // Repartidor: primer intento falla, el segundo entrega con foto y nombre
  await pr.reload();
  await expect(pr.getByText("1 por entregar. Por cobrar: RD$ 436")).toBeVisible();
  await pr.getByRole("link", { name: new RegExp(o.numero) }).click();
  await expect(pr.getByText("RD$ 436").first()).toBeVisible();
  await expect(pr.getByRole("link", { name: "Llamar" })).toHaveAttribute("href", `tel:+1${o.phone}`);
  expect(await pr.getByRole("link", { name: "Maps" }).getAttribute("href")).toContain("google.com/maps");
  await sinDesborde(pr);
  await pr.getByRole("button", { name: "Voy en camino" }).click();
  await pr.getByText("No se pudo entregar").click();
  await pr.getByLabel("Motivo").selectOption("No había nadie");
  await pr.getByRole("button", { name: "Registrar intento fallido" }).click();
  await expect(pr.getByText("Último intento: No había nadie")).toBeVisible();
  await expect(actual).toContainText("No había nadie", { timeout: 10_000 });
  await pr.getByRole("button", { name: "Voy en camino" }).click();
  await pr.getByRole("button", { name: "Marcar entregado" }).click();
  await expect(pr.getByText("Escribe quién recibió el pedido.")).toBeVisible();
  await pr.getByLabel("Quién recibe").fill("Pedro Portero");
  await pr.getByRole("button", { name: "Marcar entregado" }).click();
  await expect(pr.getByText("Toma la foto de la entrega.")).toBeVisible();
  await pr.getByLabel("Foto de la entrega").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await jpg() });
  await pr.getByRole("button", { name: "Marcar entregado" }).click();
  await expect(pr.getByText("Confirma que cobraste RD$ 436.")).toBeVisible();
  await pr.getByLabel(/Ya cobré/).check();
  await pr.getByRole("button", { name: "Marcar entregado" }).click();
  await expect(pr.getByText("Entregado. Recibió Pedro Portero.")).toBeVisible({ timeout: 15_000 });
  await expect(actual).toContainText("Entregado", { timeout: 10_000 });
  expect(await pc.evaluate(() => (window as unknown as { marca?: number }).marca)).toBe(1);
  const fin = ok(await servidor.from("orders").select("status, payments(status), shipments(proof_path)").eq("id", o.id).single()) as unknown as { status: string; payments: { status: string }[]; shipments: { proof_path: string } };
  expect(fin).toMatchObject({ status: "entregado", payments: [{ status: "aprobado" }] });
  // La foto es privada: solo abre con el enlace temporal del panel
  expect((await pc.request.get(`${URL_API}/storage/v1/object/public/entregas/${fin.shipments.proof_path}`)).ok()).toBe(false);
  await pa.reload();
  expect((await pa.request.get((await pa.getByRole("link", { name: "Ver foto de la entrega" }).getAttribute("href"))!)).ok()).toBe(true);

  await sinDesborde(pc);
  await pc.getByRole("button", { name: "Volver a pedir" }).click();
  await pc.waitForURL("**/carrito");
  await expect(pc.getByTestId("total-pedido").filter({ visible: true })).toHaveText("RD$ 236");
  // Al repartidor no le abre un pedido que no es suyo ni el panel
  const ajeno = await pedido((await servidor.from("product_variants").select("id").eq("sku", `${marca}-ruta`).single()).data!.id, null);
  await pr.goto(`/reparto/${ajeno.numero}`);
  await expect(pr.getByText("No encontramos esta página")).toBeVisible();
  expect(await pr.content()).not.toContain("Calle Secreta");
  expect(errores).toEqual([]);
});

test("rastreo público: sin datos personales y con límite de intentos", async ({ page }) => {
  const o = await pedido(await producto("rastreo"), null), otro = await pedido((await servidor.from("product_variants").select("id").eq("sku", `${marca}-rastreo`).single()).data!.id, null);
  const cuerpos: Promise<string>[] = [];
  page.on("response", (r) => { if (r.request().method() === "POST" && r.url().includes("/rastreo")) cuerpos.push(r.text()); });
  const buscar = async (numero: string, digitos: string) => {
    await page.getByLabel("Número de pedido").fill(numero);
    await page.getByLabel("Últimos 4 dígitos").fill(digitos);
    const r = page.waitForResponse((x) => x.request().method() === "POST");
    await page.getByRole("button", { name: "Rastrear pedido" }).click();
    await (await r).finished();
    await expect(page.getByRole("button", { name: "Rastrear pedido" })).toBeEnabled();
  };
  await page.goto(`/rastreo?pedido=${o.numero}`);
  await expect(page.getByLabel("Número de pedido")).toHaveValue(o.numero);
  await buscar(o.numero, o.phone.slice(-4));
  await expect(page.getByRole("heading", { name: `Pedido ${o.numero}` })).toBeVisible();
  await sinDesborde(page);
  // Se actualiza solo
  ok(await servidor.from("orders").update({ status: "confirmado" }).eq("id", o.id).select());
  await expect(page.locator('[aria-current="step"]')).toContainText("Confirmado", { timeout: 10_000 });
  const todo = (await Promise.all(cuerpos)).join("") + (await page.content());
  for (const x of ["Carla", "Calle Secreta", "Naco", "Portón verde", o.phone, "436.00", "43600", "RD$", "total"]) expect(todo, x).not.toContain(x);

  const malo = otro.phone.slice(-4) === "0000" ? "1111" : "0000";
  await buscar(otro.numero, malo);
  await expect(page.getByText("No encontramos un pedido con esos datos.")).toBeVisible();
  await buscar("SD-99999999", malo); // no existe: misma respuesta
  await expect(page.getByText("No encontramos un pedido con esos datos.")).toBeVisible();
  for (let i = 0; i < 9; i++) await buscar(otro.numero, malo);
  await buscar(otro.numero, otro.phone.slice(-4)); // ni con los dígitos correctos
  await expect(page.getByText("Demasiados intentos.")).toBeVisible();
  await buscar(o.numero, o.phone.slice(-4)); // los demás pedidos siguen bien
  await expect(page.getByRole("heading", { name: `Pedido ${o.numero}` })).toBeVisible();
  await servidor.from("rate_limits").delete().eq("action", "rastreo_fallo"); // aquí y no al final del archivo: otros grupos corren a la vez
});

test("lo escrito antes de que la página se active nunca llega a la dirección", async ({ page }) => {
  // Retrasa el código de la página para tocar el botón antes de que esté listo.
  await page.route("**/_next/static/chunks/*.js", async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await page.goto("/rastreo", { waitUntil: "commit" });
  await page.getByLabel("Número de pedido").fill("SD-99999998");
  await page.getByLabel("Últimos 4 dígitos").fill("4321");
  await page.getByLabel("Últimos 4 dígitos").press("Enter");
  await page.waitForTimeout(300);
  expect(page.url()).not.toContain("4321");
  await page.getByRole("button", { name: "Rastrear pedido" }).click(); // espera a que se active
  await expect(page.getByText("No encontramos un pedido con esos datos.")).toBeVisible();
  expect(page.url()).not.toContain("4321");
});

test("administrador: producto con foto, CSV, inventario, traslado, cupón, negocio, pago y equipo", async ({ browser }) => {
  test.setTimeout(150_000);
  const [admin, dueno, nuevo] = await Promise.all([persona("Aida Admin", "admin"), persona("Beto Bodega"), persona("Nora Nueva")]);
  ok(await servidor.from("businesses").insert({ user_id: dueno.id, name: `${marca} Colmado`, tax_id: "131000001", phone: tel(), address: "Calle 1", business_type: "Colmado" }).select());
  const p = await sesion(browser, admin.email, "/admin");
  const antes = errores.length;

  // Producto
  await p.goto("/admin/productos/nuevo");
  await p.getByLabel("Nombre", { exact: true }).fill(`${marca} Cable manual`);
  await p.getByLabel("Categoría").selectOption({ label: "Cables" });
  await p.getByLabel("SKU").fill(`${marca}-M`);
  await p.getByLabel("Precio al detalle (RD$)").fill("250");
  await p.getByLabel("Costo (RD$)").fill("100");
  // Costo y ganancia calculan el precio con ITBIS; si se escribe el precio, sale la ganancia
  await p.getByLabel("Ganancia clientes finales (%)").click();
  await p.getByRole("option", { name: "50%", exact: true }).click();
  await expect(p.getByLabel("Precio al detalle (RD$)")).toHaveValue("177");
  await expect(p.getByText("Ganas RD$ 50 por unidad")).toBeVisible();
  await p.getByLabel("Costo (RD$)").fill("200");
  await expect(p.getByLabel("Precio al detalle (RD$)")).toHaveValue("354");
  await p.getByLabel("Precio al detalle (RD$)").fill("250");
  await p.getByLabel("Costo (RD$)").fill("85.50");
  await expect(p.getByLabel("Precio al detalle (RD$)")).toHaveValue("250");
  await expect(p.getByLabel("Ganancia clientes finales (%)")).toHaveValue("147.8");
  // La lista también se maneja con el teclado
  await p.getByLabel("Ganancia empresas (%)").press("ArrowDown");
  await p.getByLabel("Ganancia empresas (%)").press("ArrowDown");
  await p.getByLabel("Ganancia empresas (%)").press("Enter");
  await expect(p.getByLabel("Ganancia empresas (%)")).toHaveValue("10");
  await expect(p.getByLabel("Precio c/u (RD$)")).toHaveValue("111");
  await p.getByLabel("Desde (unidades)").fill("6");
  await p.getByLabel("Precio c/u (RD$)").fill("260");
  await p.getByRole("button", { name: "Crear producto" }).click();
  await expect(p.getByText("Una escala cuesta más que el precio al detalle")).toBeVisible();
  await p.getByLabel("Precio c/u (RD$)").fill("180");
  await p.getByRole("button", { name: "Crear producto" }).click();
  await expect(p.getByText("Producto creado.")).toBeVisible();
  await p.reload(); // Next deja oculta la página anterior y sus campos se llaman igual
  await p.getByLabel("Agregar fotos").setInputFiles({ name: "falsa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no soy una foto") });
  await expect(p.getByText("No pudimos leer esa foto. Usa JPG, PNG o WebP.")).toBeVisible();
  await expect(p.getByRole("button", { name: "Subir foto" })).toHaveCount(0);
  await p.getByRole("button", { name: "Quitar foto" }).click();
  await p.getByLabel("Agregar fotos").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await jpg() });
  await expect(p.getByRole("button", { name: "Subir foto" })).toBeEnabled({ timeout: 100_000 }); // recorta sin tarjeta de video
  await p.getByRole("button", { name: "Subir foto" }).click();
  await expect(p.getByText("Principal", { exact: true })).toBeVisible({ timeout: 15_000 });
  await sinDesborde(p);
  await p.getByLabel("Precio al detalle (RD$)").fill("275");
  await p.getByLabel("Visible en la tienda").check();
  await p.getByRole("button", { name: "Guardar producto" }).click();
  await expect(p.getByText("Producto guardado")).toBeVisible();
  await p.goto(`/producto/${marca.toLowerCase()}-cable-manual`);
  await expect(p.locator("#contenido").getByText("RD$ 275").first()).toBeVisible();

  // CSV: primero con error, luego bien
  const archivo = (precio: string) => ({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(`producto;categoria;variante;sku;precio;costo;existencia_santo_domingo;activo\n${marca} Importado;Cables;Negro;${marca}-N;${precio};50;12;si\n${marca} Importado;Cables;Blanco;${marca}-B;150;50;3;si\n`) });
  await p.goto("/admin/productos/importar");
  await sinDesborde(p);
  await p.getByLabel("Archivo CSV").setInputFiles(archivo("mucho"));
  await expect(p.getByText("Línea 2:")).toBeVisible();
  expect((await servidor.from("product_variants").select("id").eq("sku", `${marca}-B`)).data).toEqual([]);
  await p.getByLabel("Archivo CSV").setInputFiles(archivo("150"));
  await p.getByRole("button", { name: "Importar 1 producto" }).click();
  await expect(p.getByText("Se guardaron 1 productos.")).toBeVisible();

  // Inventario
  await p.goto(`/admin/inventario?q=${marca}-N`);
  const hay = p.getByLabel(/^Cuántas hay de .*Negro/);
  await expect(hay).toHaveValue("12");
  await p.getByRole("button", { name: /^Quitar una de / }).click();
  await hay.fill("9");
  await expect(p.getByText("1 artículo por guardar")).toBeVisible();
  // Buscar otra cosa no borra lo contado
  await p.getByRole("searchbox").fill("nada-que-exista");
  await p.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(p.getByText("No encontramos artículos")).toBeVisible();
  await expect(p.getByText("1 artículo por guardar")).toBeVisible();
  await p.getByRole("searchbox").fill(`${marca}-N`);
  await p.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(hay).toHaveValue("9");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(p.getByText("Inventario guardado.")).toBeVisible();
  await p.getByRole("button", { name: "Llegó mercancía" }).click();
  await p.getByLabel(/^Cuántas llegaron de .*Negro/).fill("1");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(p.getByText("Inventario guardado.")).toBeVisible();
  await p.getByRole("button", { name: "Contar", exact: true }).click();
  await expect(hay).toHaveValue("10");
  // Si la existencia cambió mientras se contaba, no se guarda encima
  const nivel = ok(await servidor.from("inventory_levels").select("warehouse_id, variant_id, product_variants!inner(sku)").eq("product_variants.sku", `${marca}-N`).eq("on_hand", 10).single());
  const poner = async (on_hand: number) => ok(await servidor.from("inventory_levels").update({ on_hand }).eq("warehouse_id", nivel.warehouse_id).eq("variant_id", nivel.variant_id).select());
  await hay.fill("8");
  await poner(11);
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(p.getByText(/La existencia cambió a 11/)).toBeVisible();
  await poner(10);
  await p.getByRole("button", { name: "Descartar" }).click();
  await sinDesborde(p);
  await p.goto("/admin/inventario/traslados");
  await p.getByLabel("Buscar artículo").fill(`${marca}-N`);
  await p.getByRole("button", { name: "Buscar", exact: true }).click();
  await p.getByRole("button", { name: /Agregar .*Negro/ }).click();
  await p.getByLabel(/Negro \(10 disponibles\)/).fill("4");
  await p.getByRole("button", { name: "Crear traslado" }).click();
  await expect(p.getByText("Traslado creado.")).toBeVisible();
  const tarjeta = p.locator("section", { hasText: `${marca}-N` }).first();
  await tarjeta.getByRole("button", { name: "Marcar enviado" }).click();
  await expect(tarjeta.getByText("En camino")).toBeVisible();
  await tarjeta.getByRole("button", { name: /Recibido en/ }).click();
  await si(p);
  await expect.poll(async () => ok(await servidor.from("inventory_levels").select("on_hand, product_variants!inner(sku)").eq("product_variants.sku", `${marca}-N`)).map((x) => x.on_hand).sort()).toEqual([4, 6]);
  await sinDesborde(p);

  // Cupón y banner
  await p.goto("/admin/cupones/nuevo");
  await p.getByLabel("Código").fill(`${marca}-10`);
  await p.getByLabel("Descuento").fill("150");
  await p.getByRole("button", { name: "Guardar cupón" }).click();
  await expect(p.getByText("Escribe un porcentaje entero de 1 a 100.")).toBeVisible();
  await p.getByLabel("Descuento").fill("10");
  await p.getByRole("button", { name: "Guardar cupón" }).click();
  await p.waitForURL("**/admin/cupones");
  await expect(p.getByText(`${marca}-10`)).toBeVisible();
  await p.goto("/admin/banners/nuevo");
  await p.getByLabel("Título").fill(`${marca} Banner`);
  await p.getByLabel("Visible en el inicio").uncheck();
  await p.getByLabel("Imagen (opcional)").setInputFiles({ name: "b.jpg", mimeType: "image/jpeg", buffer: await jpg() });
  await expect(p.getByText("Imagen lista.")).toBeVisible({ timeout: 15_000 });
  await p.getByRole("button", { name: "Guardar banner" }).click();
  await p.waitForURL("**/admin/banners");
  await p.getByRole("link", { name: new RegExp(`${marca} Banner`) }).click();
  await p.getByRole("button", { name: "Borrar banner" }).click();
  await si(p);
  await p.waitForURL("**/admin/banners");

  // Zona: el municipio que ya está en otra zona no se duplica en silencio
  await p.goto("/admin/zonas/nueva");
  await p.getByLabel("Nombre de la zona").fill(`${marca} Zona`);
  await p.getByLabel("Costo de envío (RD$)").fill("300");
  await p.getByLabel("Provincia").selectOption({ label: "Pedernales" });
  await p.getByLabel("Municipio").selectOption({ label: "Pedernales" });
  await p.getByLabel("Sector (opcional)").fill("Sector de prueba");
  await p.getByRole("button", { name: "Agregar a la zona" }).click();
  await p.getByLabel("Zona activa").uncheck();
  await sinDesborde(p);
  await p.getByRole("button", { name: "Crear zona" }).click();
  await p.waitForURL("**/admin/zonas");
  await expect(p.getByText(`${marca} Zona`)).toBeVisible();

  // Negocio: aprobar y precio especial
  await p.goto(`/admin/negocios?q=${marca}`);
  await p.getByRole("link", { name: new RegExp(marca) }).click();
  await p.getByRole("button", { name: "Aprobar negocio" }).click();
  await si(p);
  await expect(p.getByText("Aprobado", { exact: true })).toBeVisible();
  await p.getByLabel("SKU de la variante").fill(`${marca}-M`);
  await p.getByRole("option", { name: new RegExp(`${marca}-M`) }).click();
  await p.getByLabel("Ganancia (%)").fill("30");
  await expect(p.getByLabel("Precio especial (RD$)")).toHaveValue("131");
  await p.getByLabel("Precio especial (RD$)").fill("300");
  await p.getByRole("button", { name: "Agregar precio especial" }).click();
  await expect(p.getByText("El precio especial debe ser menor que el precio al detalle.")).toBeVisible();
  await p.getByLabel("Precio especial (RD$)").fill("120");
  await p.getByRole("button", { name: "Agregar precio especial" }).click();
  await expect(p.getByText("RD$ 120 (detalle RD$ 275)")).toBeVisible();
  await expect(p.getByLabel("SKU de la variante")).toHaveValue("");
  await sinDesborde(p);

  // Pago por revisar
  const o = await pedido(await producto("pago"), dueno.id, "transferencia");
  const ruta = `${o.id}/${randomUUID()}.jpg`;
  const s = await servidor.storage.from("comprobantes").upload(ruta, await jpg(), { contentType: "image/jpeg" });
  if (s.error) throw s.error;
  const pago = ok(await servidor.from("payments").select("id").eq("order_id", o.id).single()).id;
  ok(await servidor.from("payment_proofs").insert({ payment_id: pago, storage_path: ruta }).select());
  ok(await servidor.from("payments").update({ status: "en_revision" }).eq("id", pago).select());
  await p.goto("/admin/pagos");
  const caja = p.locator("section", { hasText: o.numero });
  expect((await p.request.get((await caja.getByRole("link", { name: "Abrir comprobante" }).getAttribute("href"))!)).ok()).toBe(true);
  await caja.getByRole("button", { name: "Aprobar pago" }).click();
  await si(p);
  await expect(caja).toHaveCount(0);
  await p.goto(`/admin/pedidos/${o.numero}`);
  await expect(p.getByText("Ganancia del pedido")).toBeVisible();

  // Equipo: agrega a otra persona y no puede quitarse a sí misma
  await p.goto("/admin/equipo");
  await p.getByLabel("Correo de su cuenta").fill("no-existe@prueba.test");
  await p.getByRole("button", { name: "Agregar al equipo" }).click();
  await si(p);
  await expect(p.getByText("Esa cuenta no existe.")).toBeVisible();
  await p.getByLabel("Correo de su cuenta").fill(nuevo.email);
  await p.getByRole("button", { name: "Agregar al equipo" }).click();
  await si(p);
  await expect(p.getByRole("heading", { name: "Nora Nueva" })).toBeVisible();
  const yo = p.locator("section", { hasText: "(tú)" });
  await yo.getByLabel("Tiene acceso").uncheck();
  await yo.getByRole("button", { name: "Guardar acceso" }).click();
  await expect(p.getByText("No puedes quitarte tu propio acceso.")).toBeVisible();

  await p.goto("/admin/registro?tema=precios");
  await expect(p.getByText("Aida Admin").first()).toBeVisible();
  await expect(p.getByText("Precio: RD$ 250 → RD$ 275").first()).toBeVisible();
  expect(errores.slice(antes)).toEqual([]);
});

test("todas las pantallas del panel abren sin errores ni desborde", async ({ browser }) => {
  test.setTimeout(120_000);
  const admin = await persona("Vera Vista", "admin");
  const p = await sesion(browser, admin.email, "/admin");
  const antes = errores.length;
  const primero = async (t: string) => (await servidor.from(t).select("id").limit(1).single()).data!.id;
  const [prod, zona, banner] = await Promise.all(["products", "shipping_zones", "banners"].map(primero));
  for (const r of ["", "/pedidos", "/pagos", "/productos", "/productos?q=usb-c", `/productos/${prod}`, "/productos/nuevo?tipo=combo", "/productos/importar", "/productos/categorias", "/inventario", "/inventario?bajo=1", "/inventario/traslados", "/inventario/historial", "/devoluciones",
    "/clientes", `/clientes/${admin.id}`, "/negocios", "/zonas", `/zonas/${zona}`, "/banners", `/banners/${banner}`, "/cupones", "/metodos-de-pago", "/reportes", "/equipo", "/configuracion", "/configuracion/ayuda/envios", "/registro"]) {
    expect((await p.goto(`/admin${r}`))?.status(), r).toBe(200);
    await expect(p.getByRole("heading", { level: 1 }), r).toBeVisible();
    await expect(p.getByText(/Algo falló|No encontramos esta página/), r).toHaveCount(0);
    await sinDesborde(p);
    const chicos = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>("main button, main a, main input:not([type=hidden]), main select, main summary")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height < 43.5 && !(e as HTMLInputElement).type?.match(/checkbox|radio|file/); }).map((e) => `${e.tagName} ${e.innerText?.slice(0, 40)}`));
    expect(chicos, r).toEqual([]);
  }
  expect(errores.slice(antes)).toEqual([]);
});
