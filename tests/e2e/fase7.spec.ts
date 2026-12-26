/** Fotos de producto: el recorte corre de verdad en el navegador. */
import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1";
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
test("nuevo producto con foto: quita el fondo, centra, sube y se ve en la tienda", async ({ page }) => {
  test.setTimeout(200_000);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const dibujo = Buffer.from(await (await servidor.storage.from("productos").download("ejemplos/cargador-20-blanco.webp")).data!.arrayBuffer());
  // Producto a un lado, sobre un fondo de color con luz desigual.
  const fondo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1000"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#7a4a22"/><stop offset="1" stop-color="#c98d52"/></linearGradient></defs><rect width="1400" height="1000" fill="url(#g)"/></svg>');
  const foto = process.env.FOTO ? await sharp(process.env.FOTO).jpeg().toBuffer() : await sharp(fondo).composite([{ input: await sharp(dibujo).resize(600).toBuffer(), left: 100, top: 200 }]).jpeg().toBuffer();
  const nombre = `Foto ${randomUUID().slice(0, 8)}`;
  let id = "";
  try {
    await entrar(page, await equipo("admin"), "/admin/productos/nuevo");
    await page.getByLabel("Nombre").fill(nombre);
    await page.getByLabel("Categoría").selectOption({ label: "Cargadores" });
    await page.getByLabel("Visible en la tienda").check();
    await page.getByLabel("SKU", { exact: true }).fill(nombre.toUpperCase().replace(" ", "-"));
    await page.getByLabel("Precio al detalle (RD$)").fill("250");
    const inicio = Date.now();
    await page.getByLabel("Agregar fotos").setInputFiles({ name: "cargador.jpg", mimeType: "image/jpeg", buffer: foto });
    await expect(page.getByRole("button", { name: "Preparando las fotos" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Sin fondo" })).toBeChecked({ timeout: 150_000 });
    console.log("recorte s:", (Date.now() - inicio) / 1000);
    if (process.env.CAPTURAS) await page.locator("section").filter({ hasText: "Agregar fotos" }).screenshot({ path: `${process.env.CAPTURAS}/foto1.png` });
    // Borrar restos: quita lo tocado y se puede deshacer.
    const vista = page.getByRole("img", { name: "Foto sin fondo: cargador.jpg" });
    const centro = () => vista.evaluate((l: HTMLCanvasElement) => l.getContext("2d")!.getImageData(600, 950, 1, 1).data[3]);
    if (!process.env.FOTO) {
      expect(await centro()).toBe(255);
      await page.getByRole("button", { name: "Borrar restos" }).click();
      const c = (await vista.boundingBox())!;
      await vista.click({ position: { x: c.width / 2, y: (c.height * 950) / 1200 } });
      await expect.poll(centro).toBe(0);
      await page.getByRole("button", { name: "Deshacer" }).click();
      await expect.poll(centro).toBe(255);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Crear producto" }).click();
    await expect(page.getByText("Producto creado.")).toBeVisible({ timeout: 20_000 });
    id = page.url().match(/productos\/([0-9a-f-]{36})/)![1];
    const [f] = ok(await servidor.from("product_images").select("storage_path").eq("product_id", id));
    const { data, info } = await sharp(Buffer.from(await (await servidor.storage.from("productos").download(f.storage_path)).data!.arrayBuffer())).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([1200, 1200, 4]);
    const alfa = (x: number, y: number) => data[(y * 1200 + x) * 4 + 3];
    expect([alfa(5, 5), alfa(1194, 5), alfa(5, 1194), alfa(1194, 1194)]).toEqual([0, 0, 0, 0]);
    expect(alfa(600, 700)).toBeGreaterThan(200); // quedó centrado
    const { slug } = ok(await servidor.from("products").select("slug").eq("id", id).single());
    await page.goto(`/producto/${slug}`);
    await expect(page.getByRole("img", { name: nombre })).toBeVisible();
    if (process.env.CAPTURAS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.CAPTURAS}/foto2.png` }); }
    expect(errores).toEqual([]);
  } finally {
    if (id) {
      const r = ok(await servidor.from("product_images").select("storage_path").eq("product_id", id));
      await servidor.storage.from("productos").remove(r.map((x) => x.storage_path));
      await servidor.from("products").delete().eq("id", id);
    }
  }
});
