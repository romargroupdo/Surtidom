import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { mapaFalso } from "./mapa-falso";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1";
const creados: string[] = [];
const telefonos: string[] = [];
const telefonoNuevo = () => {
  const t = `829${randomInt(1_000_000, 9_999_999)}`;
  telefonos.push(t);
  return t;
};

test.beforeAll(async () => {
  const { count } = await servidor.from("products").select("*", { count: "exact", head: true }).eq("is_example", true);
  if (count !== 12) throw new Error("Faltan los productos de ejemplo. Corre: npm run ejemplos:cargar");
});
test.beforeEach(async () => {
  await servidor.from("rate_limits").delete().in("action", ["entrar_ip", "pedido_ip", "cotizar_ip", "cupon_ip"]);
});
test.afterAll(async () => {
  // Devuelve lo reservado y borra solo los pedidos de esta corrida.
  const { data } = await servidor.from("orders").select("id, status, payments(id, payment_proofs(storage_path))").in("contact_phone", telefonos);
  for (const o of data ?? []) {
    if (o.status !== "cancelado") await servidor.from("orders").update({ status: "cancelado" }).eq("id", o.id);
    const rutas = o.payments.flatMap((p) => p.payment_proofs.map((x) => x.storage_path));
    if (rutas.length) await servidor.storage.from("comprobantes").remove(rutas);
    await servidor.from("stock_transfers").delete().eq("order_id", o.id);
    await servidor.from("orders").delete().eq("id", o.id);
  }
  for (const id of creados) await servidor.auth.admin.deleteUser(id);
});

async function crearCuenta(aprobado = false, conDatos = true) {
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const phone = telefonoNuevo();
  const { data, error } = await servidor.auth.admin.createUser({ email, password: CLAVE, email_confirm: true, user_metadata: conDatos ? { full_name: "Ana Prueba", phone } : {} });
  if (error) throw error;
  creados.push(data.user.id);
  if (aprobado) {
    const r = await servidor.from("businesses").insert({ user_id: data.user.id, name: "Colmado Ana", tax_id: "131000001", phone, address: "Calle 1", business_type: "Colmado", status: "aprobado" });
    if (r.error) throw r.error;
  }
  return { email, id: data.user.id, phone };
}
async function entrar(page: Page, email: string, volver = "/cuenta") {
  await page.goto(`/entrar?volver=${volver}`);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => u.pathname === volver);
}
async function sinDesborde(page: Page) {
  const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(r[0], page.url()).toBeLessThanOrEqual(r[1]);
}
async function agregar(page: Page, slug: string, cantidad = 1) {
  await page.goto(`/producto/${slug}`);
  const campo = page.getByRole("textbox", { name: "Cantidad" });
  if (cantidad > 1) {
    const antes = await page.locator("#contenido").getByTestId("total").innerText();
    await expect(async () => {
      await campo.fill(String(cantidad)); // si la página aún se activa, puede volver a 1: la persona lo ve y repite
      await campo.press("Enter");
      await expect(page.locator("#contenido").getByTestId("total")).not.toHaveText(antes, { timeout: 500 });
    }).toPass();
  }
  const boton = page.getByRole("button", { name: "Agregar al carrito", exact: true });
  await expect.poll(() => boton.evaluate((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")))).toBe(true); // la página ya responde
  await boton.click();
  await expect(page.getByText("Agregado al carrito")).toBeVisible();
}
const seguir = (page: Page) => page.getByRole("button", { name: "Continuar" }).click();
test.beforeEach(({ context }) => mapaFalso(context));
async function direccion(page: Page, provincia: string, municipio: string) {
  await page.getByLabel("Provincia").selectOption({ label: provincia });
  await page.getByLabel("Municipio").selectOption({ label: municipio });
  await page.getByLabel("Sector").fill("Centro");
  await page.getByLabel("Punto de entrega en el mapa", { exact: true }).fill("19.2221, -70.5296");
  await page.getByLabel("Calle").fill("Calle Duarte");
  await page.getByLabel("Número o apartamento").fill("12");
  await page.getByLabel("Referencia").fill("Frente al parque");
}
async function datos(page: Page, telefono = telefonoNuevo()) {
  await page.getByLabel("Nombre completo").fill("Ana Prueba");
  await page.getByLabel("Teléfono").fill(telefono);
  await seguir(page);
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("invitado: carrito, pago por transferencia, comprobante y enlace privado", async ({ page, browser }) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => m.type() === "error" && errores.push(`${m.text()} ${m.location().url}`));

  // El "+" agrega directo si no hay opciones que elegir
  await page.goto("/buscar?q=audifonos+cable");
  await page.goto("/categorias/combos");
  await page.getByRole("button", { name: "Agregar Combo de carga: cargador de 20 W y cable al carrito" }).click();
  await expect(page.getByText("Agregado al carrito")).toBeVisible();
  await expect(page.getByTestId("contador").last()).toHaveText(/^1/);
  await page.getByRole("link", { name: "Ver carrito" }).click();
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 625");
  await page.getByRole("button", { name: "Agregar uno" }).click();
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 1,250");

  await page.getByLabel("¿Dónde lo recibes?").selectOption({ label: "Santo Domingo de Guzmán" });
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 1,450");
  await expect(page.getByText("Te faltan RD$ 1,250 para el envío gratis.")).toBeVisible();
  await sinDesborde(page);

  await page.getByRole("link", { name: "Continuar al pago" }).click();
  await page.getByLabel("Teléfono").fill("123");
  await seguir(page);
  await expect(page.getByText("Escribe un teléfono dominicano de 10 dígitos")).toBeVisible();
  await datos(page);
  await expect(page.getByLabel("Municipio")).toHaveValue("DO080101"); // recuerda lo elegido en el carrito
  await seguir(page);
  await expect(page.getByText("Escribe el sector")).toBeVisible();
  await direccion(page, "Distrito Nacional", "Santo Domingo de Guzmán");
  await sinDesborde(page);
  await seguir(page);
  await expect(page.getByText("Entrega el mismo día o en 1 día").filter({ visible: true })).toBeVisible();
  await seguir(page);
  await expect(page.getByRole("radio", { name: /Tarjeta/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /Transferencia/ }).check();
  await seguir(page);
  await sinDesborde(page);
  await page.getByRole("button", { name: "Confirmar pedido por RD$ 1,450", exact: true }).dblclick();

  await expect(page.getByRole("heading", { name: "Recibimos tu pedido" })).toBeVisible();
  const enlace = page.url();
  const numero = await page.getByTestId("numero").innerText();
  await expect(page.getByText("Resumen de pedido, no es comprobante fiscal.")).toBeVisible();
  await expect(page.getByText("No transfieras")).toBeVisible(); // la cuenta sigue en EJEMPLO
  await sinDesborde(page);
  await expect(page.getByText("Transfiere RD$ 1,450 y escribe")).toBeVisible();
  const { count } = await servidor.from("orders").select("*", { count: "exact", head: true }).eq("contact_phone", telefonos.at(-1)!);
  expect(count).toBe(1);

  await page.getByLabel("Comprobante de la transferencia").setInputFiles({ name: "falso.png", mimeType: "image/png", buffer: Buffer.from("<script>no soy una foto</script>") });
  await page.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(page.getByText("El archivo no es una foto ni un PDF válido.")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Comprobante de la transferencia").setInputFiles({ name: "pago.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(page.getByText("Recibimos tu comprobante y lo estamos revisando.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);
  const foto = await page.getByRole("link", { name: "Ver el comprobante enviado" }).getAttribute("href");
  expect((await page.request.get(foto!)).ok()).toBe(true);
  expect((await page.request.get(foto!.replace(/token=.*/, "token=x"))).ok()).toBe(false);

  await page.goto("/carrito");
  await expect(page.getByText("Tu carrito está vacío")).toBeVisible();
  // Otra persona: sin el enlace no hay pedido ni datos
  const otra = await browser.newContext();
  for (const url of [`http://localhost:3100/pedidos/${numero}`, enlace.replace(/clave=.{5}/, "clave=xxxxx")]) {
    const html = await (await otra.request.get(url)).text();
    expect(html).not.toContain("Calle Duarte");
    expect(html).not.toContain("Ana Prueba");
  }
  await otra.close();
  expect(errores).toEqual([]);
});

test("sin cobertura no deja continuar; el envío y el pago al recibir cambian con la zona", async ({ page }) => {
  await agregar(page, "cable-usb-c-trenzado");
  await page.goto("/carrito");
  await page.getByLabel("¿Dónde lo recibes?").selectOption({ label: "Pedernales" });
  await expect(page.getByText("Elige un municipio con entrega para continuar.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar al pago" })).toBeDisabled();
  await page.goto("/pagar");
  await datos(page);
  await direccion(page, "Pedernales", "Pedernales");
  await seguir(page);
  await expect(page.getByText("Todavía no entregamos en esa dirección.")).toBeVisible();
  await expect(page.getByText("Entrega el mismo día")).toHaveCount(0);

  await direccion(page, "Santiago", "Santiago");
  await seguir(page);
  await expect(page.getByText("Paquetería a domicilio", { exact: true })).toBeVisible();
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 600");
  await seguir(page);
  await expect(page.getByRole("radio", { name: /Pago al recibir/ })).toBeDisabled();
  await page.getByRole("button", { name: "Cambiar dirección" }).click();
  await direccion(page, "La Vega", "La Vega");
  await seguir(page);
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 450");
  await seguir(page);
  await expect(page.getByRole("radio", { name: /Pago al recibir/ })).toBeEnabled();
});

test("cuenta: conserva el carrito al entrar, paga al recibir, guarda la dirección y cancela", async ({ page }) => {
  const { email, id } = await crearCuenta();
  await agregar(page, "cargador-usb-c-45w-doble", 2);
  await entrar(page, email, "/pagar");
  // nombre y teléfono ya vienen de la cuenta: abre en la dirección
  await direccion(page, "La Vega", "La Vega");
  await seguir(page);
  await seguir(page);
  await page.getByRole("radio", { name: /Pago al recibir/ }).check();
  await seguir(page);
  await page.getByLabel("Necesito comprobante con RNC").check();
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.getByText("El RNC lleva 9 dígitos y la cédula 11")).toBeVisible();
  await page.getByLabel("RNC o cédula").fill("131-00000-1");
  await page.getByLabel("Razón social").fill("Colmado Ana SRL");
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.getByRole("heading", { name: "Pago al recibir" })).toBeVisible();
  await expect(page.getByText("Colmado Ana SRL")).toBeVisible();

  const { data: o } = await servidor.from("orders").select("id, status, warehouses(name), stock_reservations(status, quantity)").eq("user_id", id).single();
  expect(o).toMatchObject({ status: "recibido", warehouses: { name: "La Vega" }, stock_reservations: [{ status: "activa", quantity: 2 }] });
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await page.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(page.getByText("Este pedido fue cancelado.")).toBeVisible();
  const { data: r } = await servidor.from("stock_reservations").select("status").eq("order_id", o!.id);
  expect(r).toEqual([{ status: "liberada" }]);

  await page.goto("/pedidos");
  await expect(page.getByText("Cancelado")).toBeVisible();
  await page.goto("/cuenta/direcciones");
  await expect(page.getByText("Calle Duarte 12, Centro, La Vega, La Vega")).toBeVisible();
  await page.getByRole("link", { name: "Editar Casa" }).click();
  await page.getByLabel("Referencia").fill("");
  await page.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(page.getByText("Escribe una referencia para encontrarte")).toBeVisible();
  await expect(page.getByLabel("Municipio")).toHaveValue("DO040101");
  await page.getByLabel("Referencia").fill("Portón azul");
  await page.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(page.getByText("Portón azul")).toBeVisible();
  await sinDesborde(page);
});

test("cuenta: entrar desde la compra trae los datos, aunque la pantalla ya estuviera abierta", async ({ page }) => {
  const { email } = await crearCuenta();
  await agregar(page, "cable-usb-c-trenzado");
  await page.goto("/pagar");
  await expect(page.getByLabel("Nombre completo")).toHaveValue("");
  await page.getByRole("link", { name: "entra a tu cuenta" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(/^Ana Prueba, 829-/)).toBeVisible();
  await expect(page.getByText("Paso 2 de 5")).toBeVisible();
});

test("cuenta sin datos: usa su dirección, guarda lo que escribe y no lo vuelve a pedir", async ({ page }) => {
  const { email, id, phone } = await crearCuenta(false, false);
  const perfil = async () => (await servidor.from("profiles").select("full_name, phone").eq("id", id).single()).data;
  expect(await perfil()).toEqual({ full_name: "", phone: null });
  const r = await servidor.from("addresses").insert({ user_id: id, province_code: "DO0401", municipality_code: "DO040101", sector: "Centro", street: "Calle Duarte", house_number: "12", reference: "Frente al parque", phone, latitude: 19.2221, longitude: -70.5296 });
  expect(r.error).toBeNull();
  await agregar(page, "cable-usb-c-trenzado");
  await entrar(page, email, "/pagar");
  await expect(page.getByLabel("Teléfono")).toHaveValue(phone.replace(/(...)(...)(....)/, "$1-$2-$3"));
  await page.getByLabel("Nombre completo").fill("Ana Nueva");
  await seguir(page);
  await expect(page.getByRole("radio", { name: /Casa/ })).toBeChecked();
  await expect.poll(perfil).toEqual({ full_name: "Ana Nueva", phone });
  await page.reload();
  await expect(page.getByText(/^Ana Nueva, 829-/)).toBeVisible();
  await expect(page.getByLabel("Nombre completo")).toHaveCount(0);
});

test("pasos con teclado y sin movimiento: corregir uno anterior vuelve a donde estaba", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { email, id } = await crearCuenta();
  await agregar(page, "cable-usb-c-trenzado");
  await entrar(page, email, "/pagar");
  await direccion(page, "La Vega", "La Vega");
  await page.getByRole("button", { name: "Continuar" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Envío" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Pago" })).toBeFocused();
  await page.getByRole("radio", { name: /Pago al recibir/ }).press("Space");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Paso 5 de 5")).toBeVisible();
  await expect(page.locator("#pasos").getByText("Pago al recibir")).toBeVisible();
  await sinDesborde(page);

  await page.getByRole("button", { name: "Cambiar tus datos" }).press("Enter");
  await expect(page.getByText("Paso 1 de 5")).toBeVisible();
  await page.getByRole("button", { name: "Dejar como estaba" }).press("Enter");
  await expect(page.getByText("Paso 5 de 5")).toBeVisible();
  await page.getByRole("button", { name: "Cambiar tus datos" }).press("Enter");
  await datos(page);
  await expect(page.getByText("Paso 5 de 5")).toBeVisible();
  await page.getByRole("button", { name: /Confirmar pedido/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "Pago al recibir" })).toBeVisible();
  const { data } = await servidor.from("orders").select("contact_phone").eq("user_id", id).single();
  expect(data!.contact_phone).toBe(telefonos.at(-1)); // el cambio va al pedido, no a la cuenta
  expect((await servidor.from("profiles").select("phone").eq("id", id).single()).data!.phone).toBe(telefonos.at(-2));
});

test("negocio: mínimo del pedido, escala y precio al por mayor en lo cobrado", async ({ page }) => {
  const { email, id } = await crearCuenta(true);
  await entrar(page, email);
  await agregar(page, "cable-usb-c-trenzado", 6);
  await page.goto("/carrito");
  await expect(page.getByText("Te faltan RD$ 1,920 para comprar con precio al por mayor.")).toBeVisible();
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 1,500");
  const campo = page.getByRole("textbox", { name: /Cantidad de Cable/ });
  await campo.fill("20");
  await campo.press("Enter");
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 3,600");
  await expect(page.getByText("Agrega 4 más y paga RD$ 150 c/u.")).toBeVisible();
  await campo.fill("99999");
  await campo.press("Enter");
  await expect(page.getByText(/Solo podemos venderte/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar al pago" })).toBeDisabled();
  await campo.fill("24");
  await campo.press("Enter");
  await expect(page.getByTestId("total-pedido")).toHaveText("RD$ 3,600");
  await expect(page.getByText("Solo podemos venderte")).toHaveCount(0);

  await page.getByRole("link", { name: "Continuar al pago" }).click();
  await seguir(page);
  await direccion(page, "Distrito Nacional", "Santo Domingo de Guzmán");
  await seguir(page);
  await seguir(page);
  await page.getByRole("radio", { name: /Transferencia/ }).check();
  await seguir(page);
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu pedido" })).toBeVisible();
  const { data: o } = await servidor.from("orders").select("price_kind, subtotal_cents, shipping_cents, total_cents").eq("user_id", id).single();
  expect(o).toEqual({ price_kind: "mayor", subtotal_cents: 360000, shipping_cents: 0, total_cents: 360000 });
});

test("alterar el total en el navegador no cambia lo cobrado; si cambió el precio, avisa antes", async ({ page }) => {
  await agregar(page, "cable-usb-c-trenzado");
  await page.goto("/pagar");
  await datos(page);
  const telefono = telefonos.at(-1)!;
  await direccion(page, "La Vega", "La Vega");
  await seguir(page);
  await seguir(page);
  await page.getByRole("radio", { name: /Transferencia/ }).check();
  await seguir(page);
  let alterado = false;
  await page.route("**/pagar", async (ruta) => {
    const cuerpo = ruta.request().postData() ?? "";
    if (!alterado && cuerpo.includes('"totalVisto":45000')) {
      alterado = true;
      return ruta.continue({ postData: cuerpo.replace('"totalVisto":45000', '"totalVisto":100') });
    }
    return ruta.continue();
  });
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.getByText("El total cambió mientras comprabas.")).toBeVisible();
  expect(alterado).toBe(true);
  expect((await servidor.from("orders").select("id").eq("contact_phone", telefono)).data).toEqual([]);
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu pedido" })).toBeVisible();
  expect((await servidor.from("orders").select("total_cents").eq("contact_phone", telefono)).data).toEqual([{ total_cents: 45000 }]);
});

test("computadora: panel lateral al agregar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/producto/cable-usb-c-trenzado");
  await page.getByRole("button", { name: "Agregar al carrito", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Carrito" });
  await expect(panel.getByText("Cable USB-C trenzado")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Continuar al pago" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});
