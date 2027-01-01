import type { Metadata } from "next";
import Form from "next/form";
import { Boxes } from "lucide-react";
import { Encabezado, Entrada, Paginas, Pildoras } from "@/components/admin/campos";
import { ListaInventario, type Nivel } from "@/components/admin/lista-inventario";
import { Boton, BotonEnlace, EstadoVacio } from "@/components/ui/basicos";
import { almacenes, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inventario" };
export const instant = false;

export default async function Inventario({ searchParams }: PageProps<"/admin/inventario">) {
  const u = await exigirRol("admin", "almacen");
  const s = await searchParams, q = uno(s.q), bajo = s.bajo === "1", n = pagina(s.pagina), db = await clienteSesion();
  const [r, todos, yo] = await Promise.all([
    db.rpc("inventory_search", { p_text: q, p_low: bajo, p_limit: PAGINA, p_offset: (n - 1) * PAGINA }), almacenes(),
    db.from("staff_members").select("warehouse_id").eq("user_id", u.id).maybeSingle(),
  ]);
  const filas = leer(r);
  const mueve = (id: string) => u.rol === "admin" || !yo.data?.warehouse_id || yo.data.warehouse_id === id;
  return (
    <div className="space-y-5">
      <Encabezado titulo="Inventario"><BotonEnlace variante="borde" href="/admin/inventario/traslados">Traslados</BotonEnlace><BotonEnlace variante="borde" href="/admin/inventario/historial">Historial</BotonEnlace></Encabezado>
      {/* Sin recargar la página: lo contado y sin guardar se conserva al buscar otro artículo. */}
      <Form action="/admin/inventario" role="search" className="flex gap-2">
        {bajo && <input type="hidden" name="bajo" value="1" />}
        <Entrada etiqueta="Nombre, SKU o código de barras" ocultarEtiqueta name="q" type="search" defaultValue={q} placeholder="Nombre, SKU o código de barras" maxLength={80} className="flex-1" />
        <Boton variante="negro" className="px-5">Buscar</Boton>
      </Form>
      <Pildoras etiqueta="Ver" base="/admin/inventario" clave="bajo" valor={bajo ? "1" : ""} opciones={[["", "Todo"], ["1", "Por agotarse"]]} otros={{ q }} />
      {!filas.length && <EstadoVacio icono={Boxes} titulo={bajo ? "Nada por agotarse" : "No encontramos artículos"}>{bajo && "Solo aparecen los artículos con un mínimo definido."}</EstadoVacio>}
      <ListaInventario almacenes={todos.map((a) => ({ id: a.id, nombre: a.name, mueve: mueve(a.id) }))} filas={filas.map((v) => ({
        id: v.variant_id, nombre: v.variant === "Única" ? v.product : `${v.product}, ${v.variant}`, sku: v.sku, codigo: v.barcode, ejemplo: v.is_example, niveles: v.levels as unknown as Record<string, Nivel>,
      }))} />
      <Paginas base="/admin/inventario" pagina={n} total={Number(filas[0]?.total ?? 0)} por={PAGINA} otros={{ q, bajo: bajo ? "1" : "" }} />
    </div>
  );
}
