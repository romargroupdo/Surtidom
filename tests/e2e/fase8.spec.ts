/** La tienda cobra el envío con Juyendo: configuración, compra con sus datos, dirección guardada y aceptación del administrador. */
import { randomInt, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

loadEnvFile(".env.local");
const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(URL_API).hostname)) throw new Error("Estas pruebas solo corren en local");
const servidor = createClient(URL_API, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const CLAVE = "clave-de-prueba-1", marca = `P8${randomUUID().slice(0, 6)}`.toUpperCase();
const personas: string[] = [];
let producto = "";
const ok = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const conPg = async <T>(f: (pg: Client) => Promise<T>) => {
  const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:45322/postgres" });
  await pg.connect();
  try { return await f(pg); } finally { await pg.end(); }
};
const foto = (page: Page, n: string) => process.env.CAPTURAS ? page.screenshot({ path: `${process.env.CAPTURAS}/${n}.png`, fullPage: true }) : undefined;

test.afterAll(() => conPg(async (pg) => {
  await pg.query("update store_settings set value = '{\"activo\":false}' where key = 'juyendo_tienda'");
  await pg.query("delete from inventory_movements where variant_id in (select id from product_variants where product_id = $1)", [producto]);
  await pg.query("delete from orders where user_id = any($1)", [personas]);
  await pg.query("delete from inventory_levels where variant_id in (select id from product_variants where product_id = $1)", [producto]);
  await pg.query("delete from products where id = $1", [producto]);
  await pg.query("begin");
  await pg.query("set local session_replication_role = replica"); // permite retirar al admin de prueba
  await pg.query("delete from staff_members where user_id = any($1)", [personas]);
  await pg.query("commit");
  await pg.query("delete from auth.users where id = any($1)", [personas]);
}));

async function cuenta(nombre: string, rol?: string) {
  const email = `e2e-${randomUUID().slice(0, 8)}@prueba.test`;
  const { data, error } = await servidor.auth.admin.createUser({ email, password: CLAVE, email_confirm: true, user_metadata: { full_name: nombre, phone: `829${randomInt(1_000_000, 9_999_999)}` } });
  if (error) throw error;
  personas.push(data.user.id);
  if (rol) ok(await servidor.from("staff_members").insert({ user_id: data.user.id, role: rol }).select());
  return { email, id: data.user.id };
}
async function entrar(page: Page, email: string, volver: string) {
  await page.goto(`/entrar?volver=${volver}`);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => u.pathname === volver);
}
const seguir = (page: Page) => page.getByRole("button", { name: "Continuar" }).click();

test("Juyendo en la tienda: tarifa, sectores, mapa, cédula, dirección guardada y aceptación", async ({ browser }) => {
  test.setTimeout(150_000);
  const errores: string[] = [];
  const abrir = async (ancho = 360) => {
    const c = await browser.newContext({ viewport: { width: ancho, height: 760 }, locale: "es-DO", baseURL: "http://localhost:3100" }), p = await c.newPage();
    p.on("pageerror", (e) => errores.push(e.message));
    if (!process.env.CAPTURAS) await p.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }));
    return p;
  };
  const uno = async (t: string) => ok(await servidor.from(t).select("id").limit(1).single()).id as string;
  const almacen = ok(await servidor.from("warehouses").select("id").eq("is_primary", true).single()).id;
  producto = ok(await servidor.from("products").insert({ seller_id: await uno("sellers"), category_id: await uno("categories"), name: `${marca} Lámpara`, slug: marca.toLowerCase(), is_active: true }).select("id").single()).id;
  const v = ok(await servidor.from("product_variants").insert({ product_id: producto, sku: marca, price_cents: 11800, weight_grams: 700, length_cm: 30, width_cm: 20, height_cm: 10 }).select("id").single()).id;
  ok(await servidor.from("inventory_levels").insert({ warehouse_id: almacen, variant_id: v, on_hand: 9 }).select());
  const previo = (await servidor.from("juyendo_pickups").select("*").eq("warehouse_id", almacen).maybeSingle()).data;
  if (!previo) ok(await servidor.from("juyendo_pickups").insert({ warehouse_id: almacen, sender_name: "Rita", sender_phone: "8095550000", sender_document: "40212345678", address: "Calle de prueba 1", latitude: 18.48, longitude: -69.93 }).select());
  try {
    // El administrador lo activa.
    const admin = await abrir(1280), a = await cuenta("Rita Reporte", "admin");
    await entrar(admin, a.email, "/admin");
    await admin.goto("/admin/configuracion/juyendo");
    await admin.getByLabel("Cobrar los envíos con la tarifa de Juyendo, en todo el país").check();
    const caja = admin.locator("section").filter({ hasText: "Envíos en la tienda" });
    await caja.getByRole("button", { name: "Guardar" }).click();
    await expect(caja.getByText("Escribe el peso en kilos, como 0.5")).toBeVisible();
    for (const [k, x] of [["Peso (kg)", "0.5"], ["Largo (cm)", "20"], ["Ancho (cm)", "15"], ["Alto (cm)", "10"]]) await caja.getByLabel(k).fill(x);
    await caja.getByRole("button", { name: "Guardar" }).click();
    await expect(caja.getByText("Guardado.")).toBeVisible();
    await foto(admin, "j-ajuste");

    // El cliente compra a Pedernales, que no tiene zona propia.
    const p = await abrir(), cli = await cuenta("Ana Prueba");
    await entrar(p, cli.email, "/cuenta");
    const comprar = async () => {
      const carro = ok(await servidor.from("carts").upsert({ user_id: cli.id }, { onConflict: "user_id" }).select("id").single()).id;
      ok(await servidor.from("cart_items").upsert({ cart_id: carro, variant_id: v, quantity: 2 }).select());
      await p.goto("/pagar");
    };
    await comprar();
    await p.getByLabel("Provincia").selectOption({ label: "La Vega" });
    await p.getByLabel("Municipio").selectOption({ label: "La Vega" });
    await p.getByLabel("Sector").click();
    await p.getByLabel("Sector").pressSequentially("arenos");
    await p.getByRole("option", { name: "Arenoso", exact: true }).click();
    await expect(p.getByLabel("Sector")).toHaveValue("Arenoso");
    await p.getByLabel("Provincia").selectOption({ label: "Pedernales" });
    await expect(p.getByLabel("Sector")).toBeDisabled();
    await p.getByLabel("Municipio").selectOption({ label: "Pedernales" });
    await expect(p.getByLabel("Sector")).toHaveValue("");
    await p.getByLabel("Sector").fill("Sector que no aparece");
    await p.getByLabel("Calle").fill("Calle Duarte");
    await p.getByLabel("Número o apartamento").fill("12");
    await p.getByLabel("Indicaciones para el mensajero").fill("Frente al parque");
    await seguir(p);
    await expect(p.getByText("Escribe la cédula o el pasaporte")).toBeVisible();
    await expect(p.getByText("Toca el mapa para marcar dónde se entrega")).toBeVisible();
    await p.getByLabel("Cédula o pasaporte de quien recibe").fill("402-1234567-8");
    const mapa = p.getByRole("group", { name: "Mapa: Punto de entrega en el mapa" });
    await expect(mapa.getByRole("button", { name: "Acercar" })).toBeVisible();
    await mapa.click({ position: { x: 150, y: 120 } });
    await expect(mapa.locator(".leaflet-marker-icon")).toHaveCount(1);
    await foto(p, "j-direccion");
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await seguir(p);
    await expect(p.getByText("Nuestros envíos los hace la empresa Juyendo.")).toBeVisible();
    await expect(p.getByText("Flete")).toBeVisible();
    await expect(p.getByTestId("total-pedido").filter({ visible: true })).toHaveText("RD$ 533.78");
    await foto(p, "j-envio");
    const pedido = (await (await p.request.get("http://127.0.0.1:3199/cotizado")).json() as { paquete: object }).paquete;
    expect(pedido).toEqual({ articulos: [{ descripcion: "Artículos del pedido", valor: 236 }], peso_kg: 1.4, dimensiones_cm: { largo: 30, ancho: 20, alto: 20 } });
    await seguir(p);
    await expect(p.getByText("Juyendo no cobra al entregar.")).toBeVisible();
    await p.getByRole("radio", { name: /Transferencia/ }).check();
    await seguir(p);
    await p.getByRole("button", { name: "Confirmar pedido por RD$ 533.78" }).click();
    await expect(p.getByRole("heading", { name: "Recibimos tu pedido" })).toBeVisible();

    // La segunda vez basta con elegir la dirección guardada.
    await comprar();
    await expect(p.getByRole("radio", { name: /Casa/ })).toBeChecked();
    await expect(p.getByLabel("Cédula o pasaporte de quien recibe")).toHaveCount(0);
    await foto(p, "j-guardada");
    await seguir(p);
    await expect(p.getByText("Nuestros envíos los hace la empresa Juyendo.")).toBeVisible();

    // Nada existe en Juyendo hasta que el administrador lo acepta; el almacén no puede saltárselo.
    const o = ok(await servidor.from("orders").select("id, number").eq("user_id", cli.id).single());
    await admin.goto(`/admin/pedidos/${o.number}`);
    await expect(admin.getByText(/un administrador lo verifica y lo acepta aquí/)).toBeVisible();
    await conPg(async (pg) => {
      await pg.query("update payments set status = 'aprobado', approved_at = now() where order_id = $1", [o.id]);
      await pg.query("update orders set status = 'confirmado' where id = $1", [o.id]);
      await pg.query("update orders set status = 'preparando' where id = $1", [o.id]);
    });
    const bodega = await abrir(), b = await cuenta("Beto Bodega", "almacen");
    await entrar(bodega, b.email, "/admin");
    await bodega.goto(`/admin/pedidos/${o.number}`);
    await expect(bodega.getByText(/Falta que un administrador verifique/)).toBeVisible();
    await expect(bodega.getByText("40212345678")).toHaveCount(0);
    await bodega.getByRole("button", { name: "Marcar despachado" }).click();
    await expect(bodega.getByText(/tiene que verificar y aceptar el envío con Juyendo/)).toBeVisible();

    await admin.reload();
    await expect(admin.getByLabel("Cédula o pasaporte de quien recibe")).toHaveValue("40212345678");
    await expect(admin.getByLabel("Alto (cm)")).toHaveValue("20");
    await admin.getByRole("button", { name: "Calcular costo" }).click();
    await expect(admin.getByText("El cliente pagó por el envío")).toBeVisible();
    await foto(admin, "j-aceptar");
    await admin.getByRole("button", { name: "Aceptar y crear envío de prueba" }).click();
    await expect(admin.getByText(/^EN\d{9}T$/)).toBeVisible();
    const enviado = (await (await admin.request.get("http://127.0.0.1:3199/registro")).json() as { referencia_externa: string; destinatario: object }[]).findLast((x) => x.referencia_externa === o.number)!;
    expect(enviado.destinatario).toMatchObject({ provincia: "Pedernales", municipio: "Pedernales", cedula: "40212345678" });
    expect(enviado.destinatario).not.toHaveProperty("sector"); // su catálogo no lo conoce: se suelta solo eso

    // Al apagarlo vuelven las zonas.
    await admin.goto("/admin/configuracion/juyendo");
    await admin.getByLabel("Cobrar los envíos con la tarifa de Juyendo, en todo el país").uncheck();
    await caja.getByRole("button", { name: "Guardar" }).click();
    await expect(caja.getByText("Guardado.")).toBeVisible();
    await p.goto("/pagar");
    await expect(p.getByRole("button", { name: "Continuar" })).toBeVisible();
    expect(errores).toEqual([]);
  } finally {
    if (!previo) await servidor.from("juyendo_pickups").delete().eq("warehouse_id", almacen);
  }
});
