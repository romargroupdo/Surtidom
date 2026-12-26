/** Direcciones: el pin es obligatorio, se busca, se arrastra y hay mapa de respaldo. */
import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { mapaFalso, rasgo, trazo } from "./mapa-falso";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const db = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

for (const caido of [false, true]) test(`mapa ${caido ? "de respaldo" : "moderno"}: buscar mueve el pin, llena los campos y arrastrarlo los corrige`, async ({ page }) => {
  const pedidos: URL[] = [], errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => { if (/Content Security|Refused/i.test(m.text())) errores.push(m.text()); });
  await mapaFalso(page, { caido, pedidos, lugares: [rasgo(19.24, -70.53, { type: "street", name: "Avenida de Prueba", district: "Zona 3" })], calles: [rasgo(19.25, -70.54, { type: "street", name: "Calle Nueva", locality: "Arenoso" })],
    trazos: [trazo("Calle Exacta", [[-70.561, 19.2701], [-70.559, 19.2701]])] });
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const { data, error } = await db.auth.admin.createUser({ email, password: "clave-de-prueba-1", email_confirm: true, user_metadata: { full_name: "Ana Prueba", phone: `829${randomInt(1_000_000, 9_999_999)}` } });
  if (error) throw error;
  try {
    await page.goto("/entrar?volver=/cuenta/direcciones/nueva");
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill("clave-de-prueba-1");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL("**/cuenta/direcciones/nueva");
    const caja = page.getByLabel("Punto de entrega en el mapa", { exact: true }), envio = page.locator('input[name="ubicacion"]'), mapa = page.getByRole("group", { name: /^Mapa/ });
    const pin = mapa.locator(caido ? ".leaflet-marker-icon" : ".maplibregl-marker"), numero = page.getByLabel("Número o apartamento");
    await page.getByLabel("Provincia").selectOption({ label: "La Vega" });
    await page.getByLabel("Municipio").selectOption({ label: "La Vega" });
    await page.getByLabel("Sector").fill("Arenoso");
    await expect.poll(() => pedidos.some((u) => u.searchParams.get("q") === "Arenoso, La Vega")).toBe(true); // se acerca al sector
    const acercar = mapa.getByRole("button", { name: "Acercar" });
    await expect(acercar).toBeVisible();
    const b = (await acercar.boundingBox())!;
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    await expect(pin).toHaveCount(0);

    // Sin pin no se guarda, y lo escrito sigue ahí.
    await page.getByLabel("Referencia").fill("Frente al parque");
    await page.getByRole("button", { name: "Guardar dirección" }).click();
    await expect(page.getByText("Pon el pin en el mapa, donde se entrega")).toBeVisible();
    await expect(page.getByLabel("Sector")).toHaveValue("Arenoso");

    await caja.fill("av de prueba 56");
    await expect(page.getByRole("option", { name: /Avenida de Prueba 56/ })).toBeVisible();
    expect(pedidos.some((u) => u.searchParams.get("q") === "av de prueba")).toBe(true);
    await caja.press("Enter");
    await expect(envio).toHaveValue("19.240000, -70.530000");
    await expect(page.getByText("Pon el pin en el mapa, donde se entrega")).toHaveCount(0);
    await expect(caja).toHaveValue("Avenida de Prueba 56, Zona 3, La Vega");
    await expect(page.getByLabel("Calle")).toHaveValue("Avenida de Prueba");
    await expect(numero).toHaveValue("56");
    await expect(pin).toHaveCount(1);

    const arrastrar = async (x: number, y: number) => {
      await mapa.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, 120)); // la barra de abajo no debe tapar el mapa
      const c = (await pin.boundingBox())!, antes = await envio.inputValue();
      await page.mouse.move(c.x + 22, c.y + 20); await page.mouse.down(); await page.mouse.move(c.x + 22 + x, c.y + 20 + y, { steps: 6 }); await page.mouse.up();
      await expect(envio).not.toHaveValue(antes);
    };
    // Cada vez que se mueve el pin la calle es la de ese punto, aunque se hubiera escrito otra. El número escrito se respeta.
    await page.getByLabel("Calle").fill("Calle equivocada");
    await arrastrar(30, 15);
    await expect(caja).toHaveValue("Calle Nueva, Arenoso, La Vega");
    await expect(page.getByLabel("Calle")).toHaveValue("Calle Nueva");
    await expect(numero).toHaveValue(""); // el 56 era de la otra calle
    await numero.fill("Apto 3B");
    for (let i = 0; i < 4; i++) await mapa.getByRole("button", { name: "Alejar" }).click({ delay: 40 }).then(() => page.waitForTimeout(400));
    await arrastrar(80, 30);
    await expect(caja).toHaveValue("Calle Nueva, Arenoso, La Vega");
    await expect(numero).toHaveValue("Apto 3B");

    // El pin de un municipio no pasa a otro.
    await page.getByLabel("Municipio").selectOption({ label: "Constanza" });
    await expect(envio).toHaveValue("");
    await expect(pin).toHaveCount(0);
    await page.getByLabel("Municipio").selectOption({ label: "La Vega" });
    await page.waitForTimeout(1200);
    await mapa.click({ position: { x: 150, y: 120 } });
    await expect(pin).toHaveCount(1);
    await expect(page.getByLabel("Sector")).toHaveValue("Arenoso"); // sale del punto
    if (!caido) {
      // Manda la calle dibujada bajo el pin, no la que da el buscador.
      await caja.fill("19.27, -70.56");
      await expect(page.getByLabel("Calle")).toHaveValue("Calle Exacta");
    }
    const punto = (await envio.inputValue()).split(", ").map(Number);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Guardar dirección" }).click();
    await page.waitForURL("**/cuenta/direcciones");
    expect((await db.from("addresses").select("latitude, longitude, street, house_number").eq("user_id", data.user.id).single()).data).toEqual({ latitude: punto[0], longitude: punto[1], street: caido ? "Calle Nueva" : "Calle Exacta", house_number: "Apto 3B" });
    expect(errores).toEqual([]);
  } finally {
    await db.auth.admin.deleteUser(data.user.id);
  }
});
