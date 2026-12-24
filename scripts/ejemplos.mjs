// npm run ejemplos:cargar | npm run ejemplos:borrar
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { svg } from "./ejemplos-dibujos.mjs";

const accion = process.argv[2];
if (!["cargar", "borrar"].includes(accion)) throw new Error("Usa: cargar o borrar");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
if (accion === "cargar" && !local && !process.argv.includes("--en-la-nube")) {
  throw new Error("Esta base no es local. Para cargar ejemplos ahí, agrega -- --en-la-nube");
}
const db = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const ok = async (consulta) => {
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  return data;
};
const archivos = () => Object.keys(svg).map((k) => `ejemplos/${k}.webp`);

async function borrar() {
  const total = await ok(db.rpc("borrar_ejemplos"));
  for (const b of ["productos", "banners"]) await ok(db.storage.from(b).remove(archivos()));
  return total;
}

// precio, costo y escalas en pesos. escalas: [6-23, 24-99, 100+]
const v = (sku, name, precio, costo, escalas, sd, lv, extra = {}) => ({ sku, name, precio, costo, escalas, sd, lv, ...extra });
const PRODUCTOS = [
  { slug: "cargador-usb-c-20w", name: "Cargador USB-C 20 W", cat: "cargadores", marca: "ejemplo-uno", featured: true, peso: 60,
    desc: "Cargador de pared con un puerto USB-C de 20 W para celulares y tabletas compatibles.",
    fotos: ["cargador-20-negro", "cargador-20-blanco"],
    variantes: [v("EJ-C20-N", "Negro", 450, 190, [360, 320, 280], 120, 40, { foto: 0 }), v("EJ-C20-B", "Blanco", 450, 190, [360, 320, 280], 80, 30, { foto: 1 })] },
  { slug: "cargador-usb-c-45w-doble", name: "Cargador USB-C 45 W de dos puertos", cat: "cargadores", marca: "ejemplo-dos", peso: 110,
    desc: "Cargador de pared con dos puertos USB-C. Reparte la potencia cuando conectas dos equipos.",
    fotos: ["cargador-45"], variantes: [v("EJ-C45", "Única", 950, 430, [790, 710, 640], 40, 12)] },
  { slug: "cable-usb-c-trenzado", name: "Cable USB-C trenzado", cat: "cables", marca: "ejemplo-uno", featured: true, peso: 40,
    desc: "Cable USB-C a USB-C con forro trenzado de nailon. Sirve para cargar y pasar datos.",
    fotos: ["cable-trenzado"], variantes: [v("EJ-CC-1", "1 metro", 250, 85, [180, 150, 135], 300, 120), v("EJ-CC-2", "2 metros", 325, 110, [240, 205, 185], 150, 60)] },
  { slug: "cable-usb-a-usb-c", name: "Cable USB-A a USB-C", cat: "cables", marca: "ejemplo-dos", peso: 35,
    desc: "Cable de 1 metro para conectar cargadores y puertos USB-A con equipos USB-C.",
    fotos: ["cable-usb-a"], regla: { min_quantity: 12, sale_unit: "caja", units_per_box: 12 },
    variantes: [v("EJ-AC-1", "1 metro", 200, 60, [140, 120, 105], 240, 96, { oferta: 165 })] },
  { slug: "protector-transparente", name: "Protector transparente para celular", cat: "protectores", marca: "ejemplo-dos", peso: 30,
    desc: "Protector flexible transparente con bordes elevados para la pantalla y la cámara.",
    fotos: ["protector"], variantes: [v("EJ-PT-61", "6.1 pulgadas", 350, 95, [240, 200, 170], 60, 25), v("EJ-PT-67", "6.7 pulgadas", 350, 95, [240, 200, 170], 4, 0)] },
  { slug: "vidrio-templado", name: "Protector de pantalla de vidrio templado", cat: "protectores", marca: "ejemplo-uno", peso: 45,
    desc: "Lámina de vidrio templado para la pantalla. Incluye paño de limpieza.",
    fotos: ["vidrio"], variantes: [v("EJ-VT-61", "6.1 pulgadas", 250, 45, [150, 120, 95], 200, 80), v("EJ-VT-67", "6.7 pulgadas", 250, 45, [150, 120, 95], 160, 70)] },
  { slug: "audifonos-inalambricos", name: "Audífonos inalámbricos con estuche", cat: "audifonos", marca: "ejemplo-uno", featured: true, peso: 70,
    desc: "Audífonos Bluetooth con micrófono y estuche de carga USB-C.",
    fotos: ["inalambricos-negro", "inalambricos-blanco"],
    variantes: [v("EJ-AI-N", "Negro", 1450, 620, [1190, 1050, 940], 25, 10, { foto: 0, oferta: 1250 }), v("EJ-AI-B", "Blanco", 1450, 620, [1190, 1050, 940], 3, 0, { foto: 1, oferta: 1250 })] },
  { slug: "audifonos-usb-c", name: "Audífonos con cable USB-C", cat: "audifonos", marca: "ejemplo-dos", peso: 25,
    desc: "Audífonos con cable, conector USB-C, micrófono y control de volumen.",
    fotos: ["con-cable"], variantes: [v("EJ-AU-C", "Única", 395, 130, [290, 250, 220], 0, 0)] },
  { slug: "cargador-carro-dos-puertos", name: "Cargador para carro de dos puertos", cat: "carro", marca: "ejemplo-uno", peso: 45,
    desc: "Cargador para el encendedor del vehículo con un puerto USB-C y uno USB-A.",
    fotos: ["carro"], variantes: [v("EJ-CA-2", "Única", 395, 140, [295, 255, 225], 90, 35)] },
  { slug: "cargador-carro-cable-integrado", name: "Cargador para carro con cable integrado", cat: "carro", marca: "ejemplo-dos", peso: 80,
    desc: "Cargador para vehículo con cable USB-C en espiral y un puerto adicional.",
    fotos: ["carro-cable"], variantes: [v("EJ-CA-I", "Única", 525, 210, [410, 360, 320], 30, 15)] },
  { slug: "combo-carga-rapida", name: "Combo de carga: cargador de 20 W y cable", cat: "combos", marca: "ejemplo-uno", featured: true, peso: 100,
    desc: "Incluye un cargador USB-C de 20 W negro y un cable USB-C trenzado de 1 metro.",
    fotos: ["combo-carga", "cargador-20-negro", "cable-trenzado"], combo: ["EJ-C20-N", "EJ-CC-1"],
    variantes: [v("EJ-CO-1", "Única", 625, 275, [500, 440, 395])] },
  { slug: "combo-para-el-carro", name: "Combo para el carro: cargador y cable", cat: "combos", marca: "ejemplo-uno", peso: 85,
    desc: "Incluye un cargador para carro de dos puertos y un cable USB-C trenzado de 1 metro.",
    fotos: ["combo-carro", "carro", "cable-trenzado"], combo: ["EJ-CA-2", "EJ-CC-1"],
    variantes: [v("EJ-CO-2", "Única", 575, 225, [440, 385, 345])] },
];
const ZONAS = [
  { name: "EJEMPLO: Distrito Nacional", costo: 200, dias: [0, 1], method: "motorista", gratis: 2500, cod: true, alm: "Santo Domingo", muni: ["DO080101"] },
  { name: "EJEMPLO: Gran Santo Domingo", costo: 300, dias: [1, 2], method: "moto_app", gratis: 3500, cod: true, alm: "Santo Domingo", muni: ["DO080201", "DO080202", "DO080203", "DO080204", "DO080206", "DO080207"] },
  { name: "EJEMPLO: La Vega", costo: 200, dias: [0, 1], method: "motorista", gratis: 2500, cod: true, alm: "La Vega", muni: ["DO040101", "DO040103"] },
  { name: "EJEMPLO: Cibao", costo: 350, dias: [2, 3], method: "paqueteria", gratis: 5000, cod: false, alm: "La Vega", muni: ["DO030301", "DO030101", "DO040201", "DO010101", "DO030201"] },
  { name: "EJEMPLO: Sur y Este", costo: 400, dias: [2, 4], method: "paqueteria", gratis: 5000, cod: false, alm: "Santo Domingo", muni: ["DO090301", "DO090201", "DO070301", "DO100301", "DO100201"] },
];
const c = (pesos) => Math.round(pesos * 100);

async function cargar() {
  await borrar();
  for (const [k, dibujo] of Object.entries(svg)) {
    const img = await sharp(Buffer.from(dibujo)).webp({ quality: 88 }).toBuffer();
    await ok(db.storage.from("productos").upload(`ejemplos/${k}.webp`, img, { contentType: "image/webp", upsert: true, cacheControl: "3600" }));
    if (k === "combo-carga") await ok(db.storage.from("banners").upload(`ejemplos/${k}.webp`, img, { contentType: "image/webp", upsert: true }));
  }
  const seller = (await ok(db.from("sellers").select("id").limit(1).single())).id;
  const cats = Object.fromEntries((await ok(db.from("categories").select("id, slug"))).map((x) => [x.slug, x.id]));
  const alms = Object.fromEntries((await ok(db.from("warehouses").select("id, name"))).map((x) => [x.name, x.id]));
  const marcas = Object.fromEntries((await ok(db.from("brands").insert([
    { name: "Marca Uno (EJEMPLO)", slug: "ejemplo-uno" }, { name: "Marca Dos (EJEMPLO)", slug: "ejemplo-dos" }]).select("id, slug"))).map((x) => [x.slug, x.id]));

  const porSku = {};
  const ahora = Date.now();
  for (const [n, p] of PRODUCTOS.entries()) {
    const { id } = await ok(db.from("products").insert({
      seller_id: seller, category_id: cats[p.cat], brand_id: marcas[p.marca], name: p.name, slug: p.slug, description: p.desc,
      warranty: "30 días por defecto de fábrica", type: p.combo ? "combo" : "simple", is_featured: Boolean(p.featured),
      is_active: false, is_example: true, created_at: new Date(ahora - n * 60_000).toISOString(),
    }).select("id").single());
    const variantes = await ok(db.from("product_variants").insert(p.variantes.map((x, i) => ({
      product_id: id, sku: x.sku, name: x.name, price_cents: c(x.precio), offer_cents: x.oferta ? c(x.oferta) : null, weight_grams: p.peso, sort_order: i,
    }))).select("id, sku"));
    for (const x of variantes) porSku[x.sku] = x.id;
    await ok(db.from("wholesale_rules").insert({ product_id: id, ...(p.regla ?? { min_quantity: 6 }) }));
    await ok(db.from("product_images").insert(p.fotos.map((f, i) => ({
      product_id: id, storage_path: `ejemplos/${f}.webp`, alt: `${p.name}, imagen ${i + 1} de ejemplo`, sort_order: i,
      variant_id: porSku[p.variantes.find((x) => x.foto === i)?.sku] ?? null,
    }))));
    for (const x of p.variantes) {
      const variant_id = porSku[x.sku];
      await ok(db.from("variant_costs").insert({ variant_id, cost_cents: c(x.costo) }));
      await ok(db.from("price_tiers").insert([[6, 23], [24, 99], [100, null]].map(([min_quantity, max_quantity], i) => ({ variant_id, min_quantity, max_quantity, price_cents: c(x.escalas[i]) }))));
      if (p.combo) continue;
      for (const [alm, cant] of [["Santo Domingo", x.sd], ["La Vega", x.lv]]) {
        await ok(db.from("inventory_levels").insert({ warehouse_id: alms[alm], variant_id, on_hand: cant, min_stock: 5 }));
        if (cant) await ok(db.from("inventory_movements").insert({ warehouse_id: alms[alm], variant_id, type: "entrada", quantity: cant, reason: "EJEMPLO: carga inicial" }));
      }
    }
    if (p.combo) await ok(db.from("bundle_items").insert(p.combo.map((sku) => ({ bundle_variant_id: porSku[p.variantes[0].sku], component_variant_id: porSku[sku], quantity: 1 }))));
    await ok(db.from("products").update({ is_active: true }).eq("id", id)); // se publica al quedar completo
  }
  for (const z of ZONAS) {
    const { id } = await ok(db.from("shipping_zones").insert({
      name: z.name, cost_cents: c(z.costo), min_days: z.dias[0], max_days: z.dias[1], method: z.method, free_from_cents: c(z.gratis),
      allows_cod: z.cod, included_weight_grams: 5000, extra_kg_cents: c(40), preferred_warehouse_id: alms[z.alm], is_example: true,
    }).select("id").single());
    await ok(db.from("shipping_zone_areas").insert(z.muni.map((municipality_code) => ({ zone_id: id, municipality_code }))));
  }
  await ok(db.from("banners").insert({ title: "Carga rápida en combo", body: "Cargador y cable USB-C juntos", button_label: "Ver combo", link: "/producto/combo-carga-rapida", image_path: "ejemplos/combo-carga.webp", tone: "amarillo", sort_order: 0, is_example: true }));
}

if (accion === "borrar") console.log(`Listo: ${await borrar()} productos de ejemplo borrados, con sus zonas, banner e imágenes.`);
else {
  await cargar();
  console.log(`Listo: ${PRODUCTOS.length} productos y ${ZONAS.length} zonas de EJEMPLO. La tienda los muestra en un minuto o menos.`);
}
