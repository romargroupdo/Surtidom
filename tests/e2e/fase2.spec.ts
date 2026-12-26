import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1";
const creados: string[] = [];

test.beforeAll(async () => {
  const { count } = await servidor.from("products").select("*", { count: "exact", head: true }).eq("is_example", true);
  if (count !== 12) throw new Error("Faltan los productos de ejemplo. Corre: npm run ejemplos:cargar");
});
test.beforeEach(async () => {
  await servidor.from("rate_limits").delete().in("action", ["entrar_ip"]);
});
test.afterAll(async () => {
  for (const id of creados) await servidor.auth.admin.deleteUser(id);
});
async function entrarComo(page: Page, estado: "persona" | "pendiente" | "aprobado") {
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const { data, error } = await servidor.auth.admin.createUser({ email, password: CLAVE, email_confirm: true, user_metadata: { full_name: "Ana Prueba", phone: "8095551234" } });
  if (error) throw error;
  creados.push(data.user.id);
  if (estado !== "persona") {
    const r = await servidor.from("businesses").insert({ user_id: data.user.id, name: "Colmado", tax_id: "131000001", phone: "8095551234", address: "Calle 1", business_type: "Colmado", status: estado });
    if (r.error) throw r.error;
  }
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
}
async function sinDesborde(page: Page) {
  const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(r[0], page.url()).toBeLessThanOrEqual(r[1]);
}
const fijarCantidad = async (page: Page, n: number) => {
  const campo = page.getByRole("textbox", { name: "Cantidad" });
  await campo.fill(String(n));
  await campo.press("Enter");
};
/** Todo lo que llega al navegador, salvo el código de la app. */
function escuchar(page: Page) {
  const cuerpos: Promise<string>[] = [];
  page.on("response", (r) => {
    if (["document", "fetch", "xhr", "other"].includes(r.request().resourceType())) cuerpos.push(r.text().catch(() => ""));
  });
  return async () => (await Promise.all(cuerpos)).join("\n");
}
// Escalas de los audífonos de ejemplo, en centavos y en pesos.
const SECRETOS = ["119000", "105000", "94000", "1,190", "1,050", "940.00", "RD$\u00a0940", "62000", "minimoPedido", "Al mayor desde"];
const AUDIFONOS = "/producto/audifonos-inalambricos";

for (const quien of ["visitante", "persona", "pendiente"] as const) {
  test(`${quien}: precio al detalle y ningún precio al por mayor en la red`, async ({ page }) => {
    const red = escuchar(page);
    if (quien !== "visitante") await entrarComo(page, quien);
    for (const ruta of ["/", "/categorias/audifonos", AUDIFONOS]) await page.goto(ruta, { waitUntil: "networkidle" });
    await fijarCantidad(page, 100);
    await expect(page.getByTestId("precio")).toHaveText("RD$ 1,250.00");
    await expect(page.getByTestId("total")).toHaveText("RD$ 125,000.00");
    await expect(page.getByText("Precios al por mayor")).toHaveCount(0);
    const todo = await red();
    expect(todo).toContain("125000"); // control: sí se está leyendo la red
    for (const s of SECRETOS) expect(todo, s).not.toContain(s);
  });
}

test("negocio aprobado: escalas, límites y aviso de ahorro", async ({ page }) => {
  await entrarComo(page, "aprobado");
  await page.goto("/categorias/cables");
  await expect(page.getByText("Al mayor desde RD$ 135").first()).toBeVisible();
  await sinDesborde(page);

  await page.goto("/producto/cable-usb-c-trenzado");
  await expect(page.getByText("Precios al por mayor")).toBeVisible();
  for (const [n, precio] of [[5, "250.00"], [6, "180.00"], [23, "180.00"], [24, "150.00"], [99, "150.00"], [100, "135.00"]] as const) {
    await fijarCantidad(page, n);
    await expect(page.getByTestId("precio")).toHaveText(`RD$ ${precio}`);
  }
  await fijarCantidad(page, 2);
  await expect(page.getByText("Agrega 4 más y paga RD$ 180.00 c/u.")).toBeVisible();
  await sinDesborde(page);
});

test("buscar, filtrar, ordenar y quitar filtros", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Buscar" }).click();
  await page.getByRole("searchbox").first().fill("audifono inalanbrico");
  await page.getByRole("searchbox").first().press("Enter");
  await expect(page.getByRole("heading", { name: /Resultados para/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Audífonos inalámbricos con estuche" })).toBeVisible();

  await page.goto("/categorias/audifonos");
  await expect(page.getByText("2 productos")).toBeVisible();
  await page.getByRole("button", { name: "Filtros" }).click();
  await page.getByLabel("Solo disponibles").check();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/disponibles=1$/);
  await expect(page.getByText("1 producto", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filtros (1)" }).click();
  await page.getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page.getByText("2 productos")).toBeVisible();

  await page.goto("/categorias/cargadores");
  await page.getByLabel("Ordenar por").selectOption("precio_desc");
  await expect(page).toHaveURL(/orden=precio_desc/);
  await expect(page.getByRole("article").first()).toContainText("45 W");

  await page.goto("/buscar?q=%25");
  await expect(page.getByText("0 productos")).toBeVisible();
  await page.goto("/buscar?q=nevera");
  await expect(page.getByText('Sin resultados para "nevera"')).toBeVisible();
  await sinDesborde(page);
});

test("producto: variantes, existencia, entrega, compartir y combo", async ({ page }) => {
  await page.goto("/producto/cable-usb-c-trenzado");
  await page.getByText("2 metros").click();
  await expect(page.getByTestId("precio")).toHaveText("RD$ 325.00");

  await page.getByLabel("¿Dónde lo recibes?").selectOption({ label: "La Vega" });
  await expect(page.getByText("Entrega el mismo día o en 1 día")).toBeVisible();
  await expect(page.getByText("Envío: RD$ 200.00.")).toBeVisible();
  await page.getByLabel("¿Dónde lo recibes?").selectOption({ label: "Pedernales" });
  await expect(page.getByText("Todavía no entregamos en este municipio.")).toBeVisible();

  const compartir = await page.getByRole("link", { name: "Compartir por WhatsApp" }).getAttribute("href");
  expect(decodeURIComponent(compartir!)).toContain("/producto/cable-usb-c-trenzado");
  await sinDesborde(page);

  await page.goto("/producto/audifonos-usb-c");
  await expect(page.getByText("Agotado", { exact: true }).first()).toBeVisible();
  await page.goto("/producto/combo-carga-rapida");
  await expect(page.getByText("Este combo incluye")).toBeVisible();
  await page.goto("/producto/no-existe");
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
});

test("vista previa para WhatsApp y buscadores", async ({ page, request }) => {
  await page.goto("/producto/cable-usb-c-trenzado");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  const img = await request.get(new URL(og!).pathname + new URL(og!).search);
  expect(img.headers()["content-type"]).toBe("image/jpeg");
  expect((await img.body()).length).toBeLessThan(300_000);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/); // es EJEMPLO
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("cable-usb-c-trenzado");
});

test("favoritos: el visitante entra primero; luego se guardan y se quitan", async ({ page }) => {
  await page.goto(AUDIFONOS);
  const corazon = page.getByRole("button", { name: "Audífonos inalámbricos con estuche: favorito" });
  await corazon.click();
  await expect(page).toHaveURL(/\/entrar\?volver=/);

  await entrarComo(page, "persona");
  await page.goto(AUDIFONOS);
  await expect(corazon).toBeEnabled();
  await corazon.click();
  await expect(corazon).toHaveAttribute("aria-pressed", "true");
  await expect(corazon).toBeEnabled();
  await page.goto("/cuenta/favoritos");
  await expect(page.getByRole("article")).toHaveCount(1);
  await corazon.click();
  await expect(page.getByText("Aún no tienes favoritos")).toBeVisible();
});

test("los cuadros destacados se ven completos y se mueven con flechas", async ({ browser }) => {
  for (const width of [1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto("/");
    const lista = page.locator("#destacados"), ultimo = lista.locator("li").last();
    const cabe = () => ultimo.evaluate((e) => {
      const a = e.getBoundingClientRect(), b = e.parentElement!.getBoundingClientRect();
      return a.left >= b.left - 1 && a.right <= b.right + 1;
    });
    expect(await cabe()).toBe(false);
    await expect(async () => {
      await page.getByRole("button", { name: "Siguiente" }).click();
      await expect.poll(cabe, { timeout: 1500 }).toBe(true);
    }).toPass();
    await page.getByRole("button", { name: "Anterior" }).click();
    await expect.poll(() => lista.evaluate((e) => Math.round(e.scrollLeft))).toBe(0);
    await sinDesborde(page);
    await page.close();
  }
});

test("categorías: solo se ofrecen las que tienen productos; las vacías no dan error", async ({ page }) => {
  await page.goto("/categorias");
  const lista = page.locator("#contenido");
  await expect(lista.getByRole("link", { name: "Cables" })).toBeVisible();
  await expect(lista.getByRole("link", { name: "Plomería" })).toHaveCount(0);
  expect((await page.goto("/categorias/plomeria"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Plomería" })).toBeVisible();
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/cat0.png` });
});
