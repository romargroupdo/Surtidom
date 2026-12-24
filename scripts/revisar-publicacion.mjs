// npm run publicar:revisar: dice qué falta antes de vender. Lee .env.produccion. Solo consulta; no cambia nada ni muestra claves.
import { createClient } from "@supabase/supabase-js";

const e = process.env, faltas = [], avisos = [], bien = [];
const revisar = (ok, si, no, lista = faltas) => (ok ? bien.push(si) : lista.push(no));
const local = (u) => /^https?:\/\/(localhost|127\.)/.test(u ?? "");

const necesarias = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "RATE_LIMIT_SALT", "NEXT_PUBLIC_SITE_URL"].filter((k) => !e[k]);
if (necesarias.length) { console.error(`Faltan en .env.produccion: ${necesarias.join(", ")}`); process.exit(1); }
const ensayo = process.argv.includes("--ensayo"); // permite probar este programa con la base local
if (!ensayo) {
  revisar(e.NEXT_PUBLIC_SUPABASE_URL.startsWith("https://"), "Supabase está en la nube", "NEXT_PUBLIC_SUPABASE_URL debe ser la dirección https:// de Supabase en la nube");
  revisar(e.NEXT_PUBLIC_SITE_URL.startsWith("https://") && !local(e.NEXT_PUBLIC_SITE_URL), "La dirección pública usa https", "NEXT_PUBLIC_SITE_URL debe ser la dirección https:// de la tienda");
}
revisar(e.RATE_LIMIT_SALT.length >= 16, "RATE_LIMIT_SALT es suficientemente largo", "RATE_LIMIT_SALT debe tener 16 caracteres o más");
if (e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY === e.SUPABASE_SECRET_KEY || e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")) {
  console.error("ALTO: la clave secreta está puesta como pública. Corrígelo y cambia esa clave en Supabase antes de publicar."); process.exit(1);
}

const cliente = (k) => createClient(e.NEXT_PUBLIC_SUPABASE_URL, k, { auth: { persistSession: false } });
const db = cliente(e.SUPABASE_SECRET_KEY), visitante = cliente(e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const leer = async (q) => { const { data, count, error } = await q; if (error) throw new Error(error.message); return count ?? data; };
const cuantos = (t, f = (q) => q) => leer(f(db.from(t).select("*", { count: "exact", head: true })));
try {
  const [municipios, ajustes, ejemplos, zonasEj, bannersEj, activos, zonas, admins, borradores, cubos, variantes, costos] = await Promise.all([
    cuantos("municipalities"), leer(db.from("store_settings").select("key, label, is_example")),
    cuantos("products", (q) => q.eq("is_example", true)), cuantos("shipping_zones", (q) => q.eq("is_example", true)), cuantos("banners", (q) => q.eq("is_example", true)),
    cuantos("products", (q) => q.eq("is_active", true).eq("is_example", false)), cuantos("shipping_zones", (q) => q.eq("is_active", true).eq("is_example", false)),
    cuantos("staff_members", (q) => q.eq("role", "admin").eq("is_active", true)), leer(db.from("help_pages").select("title").eq("is_draft", true)), leer(db.storage.listBuckets()),
    cuantos("product_variants", (q) => q.eq("is_active", true)), cuantos("product_variants", (q) => q.eq("is_active", true).not("variant_costs", "is", null).select("*, variant_costs!inner(cost_cents)", { count: "exact", head: true })),
  ]);
  revisar(municipios === 155, "La base tiene todas las migraciones", "Faltan migraciones: corre npx supabase db push --remote");
  revisar(admins > 0, "Hay administrador", "No hay administrador: usa scripts/crear-admin.mjs");
  for (const a of ajustes.filter((x) => x.is_example)) faltas.push(`Configuración sin tu dato real: ${a.label}`);
  const ej = ejemplos + zonasEj + bannersEj;
  revisar(!ej, "No quedan datos de EJEMPLO", `Quedan ${ejemplos} productos, ${zonasEj} zonas y ${bannersEj} banners de EJEMPLO`);
  revisar(activos > 0, `${activos} productos a la venta`, "No hay productos reales a la venta");
  revisar(zonas > 0, `${zonas} zonas de envío activas`, "No hay zonas de envío reales activas: nadie podría comprar");
  revisar(costos === variantes, "Todas las variantes tienen costo", `${variantes - costos} variantes sin costo: la ganancia saldría más alta que la real`, avisos);
  revisar(!borradores.length, "Los textos de ayuda están revisados", `Textos en BORRADOR: ${borradores.map((b) => b.title).join(", ")}`, avisos);
  const privados = cubos.filter((c) => ["comprobantes", "entregas"].includes(c.id) && !c.public).length;
  revisar(privados === 2, "Comprobantes y fotos de entrega son privados", "ALTO: los archivos privados no están protegidos");
  const abiertas = [];
  for (const t of ["variant_costs", "price_tiers", "business_prices", "orders", "payments", "profiles", "addresses", "audit_log"]) {
    const { data, error } = await visitante.from(t).select("*").limit(1);
    if (!error && data.length) abiertas.push(t);
    else if (error && error.code !== "42501") throw new Error(`${t}: ${error.message}`);
  }
  revisar(!abiertas.length, "Un visitante no puede leer costos, precios al por mayor, pedidos ni clientes", `ALTO: un visitante puede leer ${abiertas.join(", ")}`);
} catch (x) { faltas.push(`No se pudo revisar la base: ${x.message}`); }

try {
  const r = await fetch(e.NEXT_PUBLIC_SITE_URL, { signal: AbortSignal.timeout(20_000) }), html = await r.text(), base = e.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  revisar(r.ok, "La tienda responde", `La tienda respondió ${r.status}`);
  revisar(r.headers.has("content-security-policy"), "Encabezados de seguridad activos", "La tienda no envía los encabezados de seguridad");
  revisar(!html.includes(e.SUPABASE_SECRET_KEY), "La clave secreta no aparece en la portada", "ALTO: la clave secreta está en la portada");
  const [mapa, sw] = await Promise.all(["/sitemap.xml", "/sw.js"].map((p) => fetch(base + p)));
  revisar((await mapa.text()).includes(`<loc>${base}</loc>`), "El mapa del sitio usa la dirección correcta", "El mapa del sitio usa otra dirección: revisa NEXT_PUBLIC_SITE_URL y vuelve a publicar");
  revisar(sw.ok, "La app se puede instalar", "Falta /sw.js");
} catch { avisos.push("La tienda todavía no responde en su dirección pública. Vuelve a correr esto después de publicar."); }

for (const [t, l] of [["BIEN", bien], ["AVISO", avisos], ["FALTA", faltas]]) for (const x of l) console.log(`${t.padEnd(6)} ${x}`);
console.log("\nRevisa a mano: correo SMTP, dirección del sitio en Supabase Auth y la tarea programada (ver docs/publicar.md).");
console.log(faltas.length ? `\nFaltan ${faltas.length} cosas antes de vender.` : "\nLista para vender.");
process.exitCode = faltas.length ? 1 : 0;
