"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { operar, type Resultado } from "@/lib/admin";
import { comprobarArchivo, permisoSubida, RUTA_IMAGEN } from "@/lib/archivos";
import { exigirRol } from "@/lib/auth";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import { casilla, enlaceInterno, entero, esquemaCuentas, esquemaId, esquemaZona, fecha, paraCampoPesos, pesos, precio, telefonoRD, texto, vacio } from "@/lib/validacion-panel";

const ADMIN = ["admin"] as ["admin"];

/* ---------- Negocios ---------- */
export const revisarNegocio = async (f: FormData) =>
  operar(ADMIN, z.object({ negocio: esquemaId, estado: z.enum(["aprobado", "rechazado", "suspendido"]), nota: z.string().trim().max(300).default("") })
    .refine((d) => d.estado === "aprobado" || d.nota.length >= 3, { path: ["nota"], message: "Escribe el motivo, con 3 letras o más" }), f,
    (d, db) => db.rpc("review_business", { p_business: d.negocio, p_status: d.estado, p_note: d.nota || undefined }), "Negocio actualizado.");

export const agregarEspecial = async (f: FormData) =>
  operar(ADMIN, z.object({ negocio: esquemaId, sku: texto(1, 60, "Escribe el SKU"), precio: precio("Escribe el precio especial"), desde: fecha, hasta: fecha })
    .refine((d) => !d.hasta || Date.parse(d.hasta) > (d.desde ? Date.parse(d.desde) : Date.now()), { path: ["hasta"], message: "La fecha final debe ser después del inicio" }), f, async (d, db) => {
    const v = await db.from("product_variants").select("id, price_cents").eq("sku", d.sku).maybeSingle();
    if (!v.data) return { mensaje: "No hay ninguna variante con ese SKU." };
    if (d.precio >= v.data.price_cents) return { mensaje: "El precio especial debe ser menor que el precio al detalle." };
    return db.from("business_prices").insert({ business_id: d.negocio, variant_id: v.data.id, price_cents: d.precio, starts_at: d.desde, ends_at: d.hasta });
  }, "Precio especial agregado.");
/** Para elegir el artículo de un precio especial. Lleva el costo: solo administradores. */
export async function articulosConPrecio(q: string) {
  await exigirRol("admin");
  const db = await clienteSesion();
  const halla = (await db.rpc("inventory_search", { p_text: String(q).slice(0, 80), p_limit: 8 })).data ?? [];
  if (!halla.length) return [];
  const { data } = await db.from("product_variants").select("id, price_cents, variant_costs(cost_cents), products(itbis_rate)").in("id", halla.map((x) => x.variant_id));
  const por = new Map((data ?? []).map((v) => [v.id, v]));
  return halla.flatMap((x) => {
    const v = por.get(x.variant_id), nombre = x.variant === "Única" ? x.product : `${x.product}, ${x.variant}`;
    return v ? [{ valor: x.sku, texto: nombre, detalle: `${x.sku}. Detalle RD$ ${paraCampoPesos(v.price_cents)}`, nombre, precio: paraCampoPesos(v.price_cents), costo: paraCampoPesos(v.variant_costs?.cost_cents), itbis: String(Math.round((v.products?.itbis_rate ?? 0) * 10000) / 100) }] : [];
  });
}
export const quitarEspecial = async (f: FormData) => operar(ADMIN, z.object({ precio: esquemaId }), f, (d, db) => db.from("business_prices").delete().eq("id", d.precio), "Precio quitado.");

/* ---------- Zonas ---------- */
export async function guardarZona(entrada: unknown, sigueEjemplo: boolean): Promise<Resultado> {
  let creada = "";
  const r = await operar(ADMIN, esquemaZona, entrada, async (z0, db) => {
    const hecho = await db.rpc("save_zone", { p: {
      id: z0.id ?? null, name: z0.nombre, cost_cents: z0.costo, min_days: z0.min, max_days: z0.max, method: z0.metodo, free_from_cents: z0.gratisDesde ?? null, allows_cod: z0.alRecibir,
      included_weight_grams: z0.pesoIncluido ?? null, extra_kg_cents: z0.kiloExtra ?? 0, preferred_warehouse_id: z0.almacen ?? null, is_active: z0.activa,
      areas: z0.areas.map((a) => ({ municipality_code: a.municipio, sector: a.sector || null })),
    } });
    if (hecho.error) return hecho;
    if (!z0.id) creada = hecho.data;
    else if (!sigueEjemplo) return db.from("shipping_zones").update({ is_example: false }).eq("id", z0.id);
  }, "Zona guardada.", ["zonas"]);
  if (r.ok && creada) redirect("/admin/zonas");
  return r;
}

/* ---------- Banners ---------- */
export async function prepararBanner() {
  await exigirRol("admin");
  return (await permisoSubida("banners", "panel", "jpg")) ?? { mensaje: "No se pudo preparar la imagen. Prueba otra vez." };
}
const esquemaBanner = z.object({
  id: vacio(esquemaId), titulo: texto(2, 80, "Escribe el título"), texto: z.string().trim().max(160), boton: z.string().trim().max(30), enlace: enlaceInterno, tono: z.enum(["amarillo", "negro"]),
  orden: entero(0, 1000, "Escribe el orden con un número"), desde: fecha, hasta: fecha, activo: casilla, imagen: vacio(z.string()), quitarImagen: casilla, ejemplo: casilla,
}).refine((d) => !d.desde || !d.hasta || d.desde < d.hasta, { path: ["hasta"], message: "La fecha final debe ser después del inicio" });
export async function guardarBanner(f: FormData): Promise<Resultado> {
  const r = await operar(ADMIN, esquemaBanner, f, async (d, db) => {
    if (d.imagen && (!RUTA_IMAGEN("panel").test(d.imagen) || (await comprobarArchivo("banners", d.imagen)) !== "ok")) return { mensaje: "La imagen no llegó bien. Prueba otra vez." };
    const fila = {
      title: d.titulo, body: d.texto, button_label: d.boton, link: d.enlace, tone: d.tono, sort_order: d.orden, starts_at: d.desde ?? null, ends_at: d.hasta ?? null, is_active: d.activo, is_example: d.ejemplo,
      ...(d.imagen ? { image_path: d.imagen } : d.quitarImagen ? { image_path: null } : {}),
    };
    return d.id ? db.from("banners").update(fila).eq("id", d.id) : db.from("banners").insert(fila);
  }, "Banner guardado.", ["banners"]);
  if (r.ok) redirect("/admin/banners");
  return r;
}
export async function borrarBanner(f: FormData): Promise<Resultado> {
  const r = await operar(ADMIN, z.object({ id: esquemaId }), f, async (d, db) => {
    const b = await db.from("banners").delete().eq("id", d.id).select("image_path").maybeSingle();
    if (b.data?.image_path?.startsWith("panel/")) await db.storage.from("banners").remove([b.data.image_path]);
    return b;
  }, "Banner borrado.", ["banners"]);
  if (r.ok) redirect("/admin/banners");
  return r;
}

/* ---------- Cupones ---------- */
const esquemaCupon = z.object({
  id: vacio(esquemaId), codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,30}$/, "Usa de 3 a 30 letras o números, sin espacios"), tipo: z.enum(["porcentaje", "monto", "envio_gratis"]),
  valor: z.string().trim(), minimo: vacio(pesos()), usos: vacio(entero(1, 1_000_000, "Escribe los usos con un número")), porCliente: entero(1, 1000, "Escribe los usos por cliente"), desde: fecha, hasta: fecha, activo: casilla,
}).refine((d) => !d.hasta || !d.desde || d.desde < d.hasta, { path: ["hasta"], message: "La fecha final debe ser después del inicio" });
export async function guardarCupon(f: FormData): Promise<Resultado> {
  const r = await operar(ADMIN, esquemaCupon, f, (d, db) => {
    const v = d.tipo === "envio_gratis" ? { success: true as const, data: 0 } : d.tipo === "porcentaje" ? entero(1, 100, "").safeParse(d.valor) : precio().safeParse(d.valor);
    if (!v.success) return Promise.resolve({ mensaje: d.tipo === "porcentaje" ? "Escribe un porcentaje entero de 1 a 100." : "Escribe el monto del descuento." });
    const fila = { code: d.codigo, type: d.tipo, value: v.data, min_subtotal_cents: d.minimo ?? 0, max_uses: d.usos ?? null, max_uses_per_customer: d.porCliente, ...(d.desde && { starts_at: d.desde }), ends_at: d.hasta ?? null, is_active: d.activo };
    return d.id ? db.from("coupons").update(fila).eq("id", d.id) : db.from("coupons").insert(fila);
  }, "Cupón guardado.");
  if (r.ok) redirect("/admin/cupones");
  return r;
}

/* ---------- Métodos de pago ---------- */
export const guardarMetodo = async (f: FormData) =>
  operar(ADMIN, z.object({ codigo: z.enum(["transferencia", "contra_entrega"]), descripcion: z.string().trim().max(160), maximo: vacio(precio()), activo: casilla }), f, (d, db) =>
    db.from("payment_methods").update({ description: d.descripcion, max_amount_cents: d.maximo ?? null, is_active: d.activo }).eq("code", d.codigo), "Método guardado.", ["pagos"]);

/* ---------- Equipo ---------- */
const rol = z.enum(["admin", "almacen", "repartidor"]);
export const agregarEquipo = async (f: FormData) =>
  operar(ADMIN, z.object({ correo: z.email("Escribe un correo válido"), rol, almacen: vacio(esquemaId) }), f, async (d, db) => {
    const { data } = await clienteSecreto().rpc("find_user_by_email", { p_email: d.correo });
    if (!data) return { mensaje: "Esa cuenta no existe. Pídele que se registre primero en la tienda." };
    return db.from("staff_members").insert({ user_id: data, role: d.rol, warehouse_id: d.rol === "almacen" ? (d.almacen ?? null) : null });
  }, "Persona agregada al equipo.");
export const cambiarEquipo = async (f: FormData) =>
  operar(ADMIN, z.object({ persona: esquemaId, rol, almacen: vacio(esquemaId), activo: casilla }), f, (d, db, u) => {
    if (d.persona === u.id && (d.rol !== "admin" || !d.activo)) return Promise.resolve({ mensaje: "No puedes quitarte tu propio acceso. Pídeselo a otro administrador." });
    return db.from("staff_members").update({ role: d.rol, warehouse_id: d.rol === "almacen" ? (d.almacen ?? null) : null, is_active: d.activo }).eq("user_id", d.persona);
  }, "Acceso actualizado.");

/* ---------- Configuración ---------- */
const AJUSTES = {
  whatsapp: telefonoRD, horas_para_transferir: entero(1, 720, "Escribe de 1 a 720 horas"), minimo_mayor_centavos: pesos("Escribe el pedido mínimo"),
  existencia_baja: entero(0, 1000, "Escribe un número de 0 a 1000"), envio_itbis: casilla,
} as const;
export async function guardarAjuste(f: FormData): Promise<Resultado> {
  const clave = String(f.get("clave")) as keyof typeof AJUSTES;
  if (!Object.hasOwn(AJUSTES, clave)) return { mensaje: "Vuelve a cargar la página." };
  return operar(ADMIN, z.object({ valor: AJUSTES[clave] as z.ZodType<string | number | boolean> }), { valor: f.get("valor") ?? (clave === "envio_itbis" ? false : "") }, (d, db) =>
    db.from("store_settings").update({ value: d.valor, is_example: false }).eq("key", clave), "Guardado.", ["ajustes", "productos"]);
}
export const guardarCuentas = async (cuentas: unknown) =>
  operar(ADMIN, esquemaCuentas, cuentas, (d, db) => {
    if (d.some((c) => Object.values(c).some((v) => /ejemplo/i.test(v)))) return Promise.resolve({ mensaje: "Cambia todos los datos que dicen EJEMPLO." });
    return db.from("store_settings").update({ value: d, is_example: false }).eq("key", "cuentas_bancarias");
  }, "Cuentas guardadas. Ya se muestran a quien paga por transferencia.");
export const guardarAyuda = async (f: FormData) =>
  operar(ADMIN, z.object({ slug: z.string().max(60), titulo: texto(2, 80, "Escribe el título"), contenido: texto(10, 20_000, "Escribe el texto"), listo: casilla }), f, (d, db) =>
    db.from("help_pages").update({ title: d.titulo, content: d.contenido.replaceAll("\r\n", "\n"), is_draft: !d.listo }).eq("slug", d.slug), "Página guardada.", ["ayuda"]);
