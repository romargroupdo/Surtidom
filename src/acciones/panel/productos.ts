"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { leer, mensajeDe, operar, type Resultado } from "@/lib/admin";
import { comprobarArchivo, permisoSubida, RUTA_IMAGEN } from "@/lib/archivos";
import { exigirRol } from "@/lib/auth";
import { leerCsv, revisarImportacion, type Revision } from "@/lib/csv";
import { productosPorSlug } from "@/lib/producto-panel";
import { clienteSesion } from "@/lib/supabase/server";
import { aFilaProducto, aSlug, casilla, entero, esquemaId, esquemaProducto, texto, vacio } from "@/lib/validacion-panel";

export async function guardarProducto(entrada: unknown, sigueEjemplo: boolean): Promise<Resultado & { creado?: string }> {
  let creado = "";
  const r = await operar(["admin"], esquemaProducto, entrada, async (p, db) => {
    let slug = aSlug(p.nombre) || "producto";
    if (p.id) slug = leer(await db.from("products").select("slug").eq("id", p.id).single()).slug; // los enlaces ya compartidos no cambian
    else {
      const usados = new Set(leer(await db.from("products").select("slug").like("slug", `${slug}%`)).map((x) => x.slug));
      for (let n = 2, base = slug; usados.has(slug); n++) slug = `${base}-${n}`;
    }
    const hecho = await db.rpc("save_product", { p: aFilaProducto(p, slug) });
    if (hecho.error) return hecho;
    if (!p.id) creado = hecho.data;
    else if (!sigueEjemplo) return db.from("products").update({ is_example: false }).eq("id", p.id);
  }, "Producto guardado.", ["productos"]);
  // La pantalla sube las fotos antes de pasar a la ficha.
  return r.ok && creado ? { ...r, creado } : r;
}

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export async function prepararFoto(producto: string, tipo: string) {
  await exigirRol("admin");
  if (!esquemaId.safeParse(producto).success || !Object.hasOwn(EXTENSION, tipo)) return { mensaje: "Vuelve a cargar la página." };
  return (await permisoSubida("productos", producto, EXTENSION[tipo as keyof typeof EXTENSION])) ?? { mensaje: "No se pudo preparar la foto. Prueba otra vez." };
}
export const guardarFoto = async (producto: string, ruta: string, alt: string, variante: string) =>
  operar(["admin"], z.object({ producto: esquemaId, ruta: z.string(), alt: z.string().trim().max(160), variante: vacio(esquemaId) }), { producto, ruta, alt, variante }, async (d, db) => {
    if (!RUTA_IMAGEN(d.producto).test(d.ruta) || (await comprobarArchivo("productos", d.ruta)) !== "ok") return { mensaje: "La foto no llegó bien. Prueba otra vez." };
    const { count } = await db.from("product_images").select("*", { count: "exact", head: true }).eq("product_id", d.producto);
    return db.from("product_images").insert({ product_id: d.producto, storage_path: d.ruta, alt: d.alt, variant_id: d.variante ?? null, sort_order: count ?? 0 });
  }, "Foto agregada.", ["productos"]);

export const cambiarFoto = async (f: FormData) =>
  operar(["admin"], z.object({ foto: esquemaId, hacer: z.enum(["principal", "borrar"]) }), f, async (d, db) => {
    const foto = leer(await db.from("product_images").select("id, product_id, storage_path").eq("id", d.foto).single());
    if (d.hacer === "borrar") {
      const r = await db.from("product_images").delete().eq("id", foto.id);
      // Los dibujos de ejemplo se comparten: esos los quita su propio comando.
      if (!r.error && foto.storage_path.startsWith(`${foto.product_id}/`)) await db.storage.from("productos").remove([foto.storage_path]);
      return r;
    }
    const todas = leer(await db.from("product_images").select("id").eq("product_id", foto.product_id).order("sort_order"));
    const orden = [foto.id, ...todas.map((x) => x.id).filter((x) => x !== foto.id)];
    const r = await Promise.all(orden.map((id, i) => db.from("product_images").update({ sort_order: i }).eq("id", id)));
    return r.find((x) => x.error) ?? { error: null };
  }, "Fotos actualizadas.", ["productos"]);

export const guardarCategoria = async (f: FormData) =>
  operar(["admin"], z.object({ id: vacio(esquemaId), nombre: texto(2, 60, "Escribe el nombre de la categoría"), icono: z.string().regex(/^[a-z-]{2,30}$/), orden: entero(0, 1000, "Escribe el orden con un número"), activa: casilla }), f, (d, db) => {
    const fila = { name: d.nombre, icon: d.icono, sort_order: d.orden, is_active: d.activa };
    return d.id ? db.from("categories").update(fila).eq("id", d.id) : db.from("categories").insert({ ...fila, slug: aSlug(d.nombre) });
  }, "Categoría guardada.", ["categorias", "productos"]);

/* ---------- Importar CSV: primero se revisa completo; luego cada producto se guarda entero o no se guarda ---------- */

async function revisar(textoCsv: string): Promise<Revision> {
  const db = await clienteSesion();
  let slugs: string[] = [], skus: string[] = [];
  try {
    const [titulos = [], ...filas] = leerCsv(textoCsv);
    const col = (n: string) => titulos.findIndex((t) => aSlug(t) === n);
    slugs = [...new Set(filas.map((f) => aSlug(f[col("producto")] ?? "")).filter(Boolean))].slice(0, 1000);
    skus = [...new Set(filas.map((f) => (f[col("sku")] ?? "").trim()).filter(Boolean))].slice(0, 1000);
  } catch { /* revisarImportacion explica el error */ }
  const [categorias, almacenes, existentes] = await Promise.all([
    db.from("categories").select("id, name"), db.from("warehouses").select("id, name").eq("is_active", true), productosPorSlug(db, slugs),
  ]);
  const duenos = new Map<string, string>();
  for (let i = 0; i < skus.length; i += 60) leer(await db.from("product_variants").select("sku, product_id").in("sku", skus.slice(i, i + 60))).forEach((v) => duenos.set(v.sku, v.product_id));
  return revisarImportacion(textoCsv, { categorias: leer(categorias), almacenes: leer(almacenes), existentes, skus: duenos });
}
export type VistaRevision = { errores: Revision["errores"]; productos: { nombre: string; nuevo: boolean; variantes: number }[] };
const MAX_CSV = 900_000; // el servidor recibe hasta 1 MB

export async function revisarCsv(textoCsv: string): Promise<VistaRevision> {
  await exigirRol("admin");
  if (typeof textoCsv !== "string" || textoCsv.length > MAX_CSV) return { productos: [], errores: [{ linea: 1, mensaje: "El archivo es demasiado grande. Divídelo en partes." }] };
  const r = await revisar(textoCsv);
  return { errores: r.errores, productos: r.productos.map(({ nombre, nuevo, variantes }) => ({ nombre, nuevo, variantes })) };
}
export async function importarCsv(textoCsv: string): Promise<{ guardados: number; errores: string[] }> {
  await exigirRol("admin");
  if (typeof textoCsv !== "string" || textoCsv.length > MAX_CSV) return { guardados: 0, errores: ["El archivo es demasiado grande."] };
  const r = await revisar(textoCsv);
  if (r.errores.length) return { guardados: 0, errores: ["El archivo tiene errores. Revísalo otra vez."] };
  const db = await clienteSesion();
  const errores: string[] = [];
  let guardados = 0;
  for (const p of r.productos) {
    const hecho = await db.rpc("save_product", { p: aFilaProducto(p.datos, p.slug, false) });
    if (hecho.error) {
      errores.push(`${p.nombre}: ${mensajeDe(hecho.error)}`);
      continue;
    }
    guardados++;
    if (!p.existencias.length) continue;
    const ids = new Map(leer(await db.from("product_variants").select("id, sku").eq("product_id", hecho.data)).map((v) => [v.sku, v.id]));
    for (const e of p.existencias) {
      const x = await db.rpc("adjust_stock", { p_warehouse: e.almacen, p_variant: ids.get(e.sku)!, p_type: "entrada", p_quantity: e.cantidad, p_reason: "Importado por CSV" });
      if (x.error) errores.push(`${p.nombre}, existencia de ${e.sku}: ${mensajeDe(x.error)}`);
    }
  }
  updateTag("productos");
  refresh();
  return { guardados, errores };
}
