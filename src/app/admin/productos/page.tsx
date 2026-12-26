import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { Buscar, Encabezado, Lista, Paginas, Pildoras } from "@/components/admin/campos";
import { BotonEnlace, EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { buscable, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero } from "@/lib/formato";
import { urlArchivo } from "@/lib/sitio";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Productos" };
export const instant = false;
const VER: [string, string][] = [["", "Todos"], ["visibles", "Visibles"], ["ocultos", "Ocultos"], ["ejemplos", "EJEMPLO"]];

export default async function Productos({ searchParams }: PageProps<"/admin/productos">) {
  await exigirRol("admin");
  const s = await searchParams, q = buscable(uno(s.q)), n = pagina(s.pagina), ver = VER.find(([v]) => v === s.ver)?.[0] ?? "";
  const db = await clienteSesion();
  let c = db.from("products").select("id, name, type, is_active, is_example, categories(name), product_images(storage_path, sort_order), product_variants(sku, price_cents)", { count: "exact" });
  if (ver === "ejemplos") c = c.eq("is_example", true);
  else if (ver) c = c.eq("is_active", ver === "visibles");
  if (q) {
    const porSku = leer(await db.from("product_variants").select("product_id").or(`sku.ilike.%${q}%,barcode.eq.${q}`).limit(50)).map((v) => v.product_id);
    // search_text ya está sin acentos ni mayúsculas.
    c = c.or([`search_text.ilike.%${q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()}%`, ...(porSku.length ? [`id.in.(${porSku.join(",")})`] : [])].join(","));
  }
  const r = await c.order("name").range((n - 1) * PAGINA, n * PAGINA - 1), filas = leer(r);
  return (
    <div className="space-y-5">
      <Encabezado titulo="Productos"><BotonEnlace href="/admin/productos/nuevo">Nuevo producto</BotonEnlace></Encabezado>
      <div className="flex flex-wrap gap-2">
        <BotonEnlace variante="borde" href="/admin/productos/nuevo?tipo=combo">Nuevo combo</BotonEnlace><BotonEnlace variante="borde" href="/admin/productos/importar">Importar CSV</BotonEnlace><BotonEnlace variante="borde" href="/admin/productos/categorias">Categorías</BotonEnlace>
      </div>
      <Buscar base="/admin/productos" valor={q} etiqueta="Nombre, SKU o código de barras" otros={{ ver }} />
      <Pildoras etiqueta="Ver" base="/admin/productos" clave="ver" valor={ver} opciones={VER} otros={{ q }} />
      {!filas.length ? <EstadoVacio icono={PackageSearch} titulo="No encontramos productos" /> : (
        <Lista>
          {filas.map((p) => {
            const foto = p.product_images.toSorted((a, b) => a.sort_order - b.sort_order)[0], precios = p.product_variants.map((v) => v.price_cents), min = Math.min(...precios);
            return (
              <li key={p.id}>
                <Link href={`/admin/productos/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-suave">
                  <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-suave">{foto && <Image src={urlArchivo("productos", foto.storage_path)} alt="" fill sizes="56px" className="object-contain mix-blend-multiply" />}</span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-sm text-gris">{p.categories?.name}. {p.product_variants.length} {p.product_variants.length === 1 ? "variante" : "variantes"}. {precios.length > 0 && `${Math.max(...precios) > min ? "Desde " : ""}${dinero(min)}`}</span>
                    <span className="flex flex-wrap gap-1.5">{!p.is_active && <Etiqueta tono="error">Oculto</Etiqueta>}{p.type === "combo" && <Etiqueta>Combo</Etiqueta>}{p.is_example && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </Lista>
      )}
      <Paginas base="/admin/productos" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ q, ver }} />
    </div>
  );
}
