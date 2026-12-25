import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const creados: string[] = [];
const correoNuevo = () => {
  const c = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  creados.push(c);
  return c;
};
const CLAVE = "clave-de-prueba-1";

test.beforeEach(async () => {
  await servidor.from("rate_limits").delete().in("action", ["entrar_ip", "registro_ip", "recuperar_ip"]);
});
test.afterAll(async () => {
  const { data } = await servidor.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((x) => creados.includes(x.email ?? ""))) await servidor.auth.admin.deleteUser(u.id);
});

async function sinDesborde(page: Page) {
  const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(r[0], page.url()).toBeLessThanOrEqual(r[1]);
}
/** Con streaming el código HTTP puede ser 200; lo importante es que no llegue nada del panel. */
async function cerrada(page: Page, ruta: string) {
  const html = (await (await page.request.get(ruta)).text()).replaceAll("<!-- -->", "");
  for (const texto of ["por atender", "por aprobar", "Zonas y tarifas", "se construye en la Fase", "Entregas de hoy", "Por entregar", "Por cobrar"]) expect(html, ruta).not.toContain(texto);
  await page.goto(ruta);
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
}
async function registrar(page: Page, volver = "/cuenta") {
  const correo = correoNuevo();
  await page.goto(`/crear-cuenta?volver=${encodeURIComponent(volver)}`);
  await page.getByLabel("Nombre completo").fill("Ana Prueba");
  await page.getByLabel("Teléfono").fill("809-555-1234");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await sinDesborde(page);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await activar(page, correo);
  return correo;
}
/** Abre el enlace del último correo que recibió esa dirección. */
async function enlaceDe(page: Page, correo: string, tipo: "signup" | "recovery") {
  let html = "";
  await expect.poll(async () => {
    const r = await (await page.request.get(`http://127.0.0.1:45324/api/v1/search?query=${encodeURIComponent(`to:${correo}`)}`)).json();
    if (r.messages?.length) html = (await (await page.request.get(`http://127.0.0.1:45324/api/v1/message/${r.messages[0].ID}`)).json()).HTML;
    return html;
  }, { timeout: 15_000 }).toContain(`type=${tipo}`);
  const enlace = new URL(html.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&"));
  return enlace.pathname + enlace.search;
}
async function activar(page: Page, correo: string) {
  await expect(page.getByText(`Revisa ${correo}`)).toBeVisible({ timeout: 15_000 }); // incluye enviar el correo
  await page.goto(await enlaceDe(page, correo, "signup"));
  await sinDesborde(page);
  await page.getByRole("button", { name: "Activar mi cuenta" }).click();
  await expect(page).toHaveURL(/\/cuenta/);
}

test("las páginas públicas caben en 360 px y no dan errores", async ({ page }) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  for (const ruta of ["/", "/categorias", "/categorias/cables", "/carrito", "/pedidos", "/ayuda", "/ayuda/garantia", "/entrar", "/crear-cuenta", "/recuperar", "/buscar", "/producto/audifonos-inalambricos"]) {
    expect((await page.goto(ruta))?.status(), ruta).toBe(200);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await sinDesborde(page);
  }
  expect(errores).toEqual([]);
  expect((await page.goto("/no-existe"))?.status()).toBe(404);
});

test("registro, saludo, solicitud de negocio y panel cerrado", async ({ page }) => {
  await registrar(page, "/cuenta/negocio");
  await expect(page).toHaveURL(/\/cuenta\/negocio$/);

  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByText("Escribe el nombre del negocio")).toBeVisible();
  await expect(page.getByLabel("Nombre del negocio")).toBeFocused();

  await page.getByLabel("Nombre del negocio").fill("Colmado Prueba");
  await page.getByLabel("RNC o cédula").fill("131-00000-1");
  await page.getByLabel("Dirección").fill("Calle Prueba 1");
  await page.getByLabel("Tipo de negocio").selectOption("Colmado");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByText("Tu solicitud está en revisión")).toBeVisible();
  await sinDesborde(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();
  for (const ruta of ["/admin", "/admin/negocios", "/reparto"]) {
    await cerrada(page, ruta);
  }
});

test("desde Entrar se crea una cuenta de empresa, que queda en revisión", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("link", { name: "Para mi empresa" }).click();
  await expect(page.getByRole("link", { name: "Para mi empresa" })).toHaveAttribute("aria-current", "page");
  await sinDesborde(page);
  const correo = correoNuevo(), empresa = `Colmado ${correo.slice(4, 12)}`, crear = page.getByRole("button", { name: "Crear cuenta de empresa" });
  await page.getByLabel("Nombre de la empresa").fill(empresa);
  await page.getByLabel("RNC o cédula").fill("123");
  await page.getByLabel("Tipo de negocio").selectOption("Colmado");
  await page.getByLabel("Dirección de la empresa").fill("Calle Prueba 1");
  await page.getByLabel("Persona de contacto").fill("Ana Prueba");
  await page.getByLabel("Teléfono").fill("809-555-1234");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await crear.click();
  await expect(page.getByText("El RNC lleva 9 dígitos")).toBeVisible();
  await expect(page.getByLabel("Nombre de la empresa")).toHaveValue(empresa);

  await page.getByLabel("RNC o cédula").fill("131-00000-1");
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await crear.click();
  await expect(crear).toHaveCount(0);

  // Sin confirmar no entra, y el correo no se da por bueno.
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Falta confirmar tu correo")).toBeVisible();
  expect((await servidor.from("businesses").select("id").eq("name", empresa)).data).toEqual([]);

  const enlace = await enlaceDe(page, correo, "signup");
  await page.goto(enlace);
  await page.getByRole("button", { name: "Activar mi cuenta" }).click();
  await expect(page).toHaveURL(/\/cuenta\/negocio$/);
  await expect(page.getByText("Tu solicitud está en revisión")).toBeVisible();
  const { data } = await servidor.from("businesses").select("tax_id, phone, business_type, status").eq("name", empresa).single();
  expect(data).toEqual({ tax_id: "131000001", phone: "8095551234", business_type: "Colmado", status: "pendiente" });
});

test("las rutas privadas piden entrar y 'volver' no sale del sitio", async ({ page }) => {
  for (const ruta of ["/cuenta", "/admin", "/reparto"]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(new RegExp(`/entrar\\?volver=${encodeURIComponent(ruta)}`));
  }
  await registrar(page, "//malo.example");
  await expect(page).toHaveURL("http://localhost:3100/cuenta");
});

test("cada rol entra solo a lo suyo", async ({ page }) => {
  const correo = await registrar(page);
  await expect(page.getByRole("heading", { name: "Ana Prueba" })).toBeVisible();
  const { data: lista } = await servidor.auth.admin.listUsers({ perPage: 1000 });
  const id = lista.users.find((u) => u.email === correo)!.id;

  await servidor.from("staff_members").insert({ user_id: id, role: "almacen" });
  expect((await page.goto("/admin"))?.status()).toBe(200);
  await expect(page.getByText("Pedidos por atender")).toBeVisible();
  await expect(page.getByRole("link", { name: "Reportes" })).toHaveCount(0);
  await sinDesborde(page);
  await cerrada(page, "/admin/reportes");
  await cerrada(page, "/reparto");

  await servidor.from("staff_members").update({ role: "repartidor" }).eq("user_id", id);
  await cerrada(page, "/admin");
  expect((await page.goto("/reparto"))?.status()).toBe(200);
  await sinDesborde(page);
});

test("recupera la contraseña por correo y el enlace sirve una sola vez", async ({ page }) => {
  const correo = await registrar(page);
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL("http://localhost:3100/");

  await page.goto("/recuperar");
  await page.getByLabel("Correo").fill(correo);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Si ese correo tiene una cuenta")).toBeVisible();

  const enlace = await enlaceDe(page, correo, "recovery");
  await page.goto(enlace);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/cuenta\/clave$/);
  await page.getByLabel("Contraseña nueva").fill("otra-clave-22");
  await page.getByLabel("Repite la contraseña").fill("otra-clave-22");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByText("Contraseña actualizada")).toBeVisible();

  await page.goto(enlace);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("venció o ya se usó")).toBeVisible();
});

test("bloquea después de muchos intentos fallidos", async ({ page }) => {
  await page.goto("/entrar");
  const correo = correoNuevo();
  for (let i = 0; i < 9; i++) {
    await page.getByLabel("Correo").fill(correo);
    await page.getByLabel("Contraseña", { exact: true }).fill("mala-clave");
    const respuesta = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await (await respuesta).finished();
    await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  }
  await expect(page.getByText("Demasiados intentos")).toBeVisible();
});
