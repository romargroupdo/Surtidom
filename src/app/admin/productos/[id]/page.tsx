import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cambiarFoto } from "@/acciones/panel/productos";
import { Encabezado, Seccion } from "@/components/admin/campos";
import { EditorProducto } from "@/components/admin/editor-producto";
import { FormAccion } from "@/components/admin/formulario";
import { SubirFoto } from "@/components/admin/subir-foto";
import { Aviso, BotonEnlace, Etiqueta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { productoPanel } from "@/lib/producto-panel";
import { urlArchivo } from "@/lib/sitio";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Editar producto" };
export const instant = false;

export default async function Producto({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  await exigirRol("admin");
  const [{ id }, s] = await Promise.all([params, searchParams]);
  const db = await clienteSesion();
  const esNuevo = id === "nuevo";
  const p = esNuevo ? null : esquemaId.safeParse(id).success ? await productoPanel(db, id) : null;
  if (!esNuevo && !p) notFound();
  const [categorias, marcas] = await Promise.all([db.from("categories").select("id, name").order("sort_order"), db.from("brands").select("name").order("name")]);
  const tipo = p?.tipo ?? (s.tipo === "combo" ? "combo" : "simple");
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/productos", texto: "Productos" }} titulo={p ? p.nombre : tipo === "combo" ? "Nuevo combo" : "Nuevo producto"}>
        {p?.activo && <BotonEnlace variante="borde" href={`/producto/${p.slug}`}>Ver en la tienda</BotonEnlace>}
      </Encabezado>
      {s.creado === "1" && <Aviso tipo="exito">Producto creado.{!p?.fotos.length && " Agrega sus fotos."}{tipo === "simple" && " Registra la existencia en Inventario."}</Aviso>}
      {s.fotos === "faltan" && <Aviso tipo="error">No subieron todas las fotos. Agrega aquí las que falten.</Aviso>}
      {p && (
        <Seccion titulo="Fotos">
          {p.fotos.length > 0 && (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
              {p.fotos.map((f, i) => (
                <li key={f.id} className="space-y-2">
                  <div className="relative aspect-square overflow-hidden rounded-2xl bg-suave"><Image src={urlArchivo("productos", f.storage_path)} alt={f.alt} fill sizes="200px" className="object-contain mix-blend-multiply" /></div>
                  {i === 0 ? <Etiqueta>Principal</Etiqueta> : <FormAccion accion={cambiarFoto} boton="Hacer principal" variante="texto" ocultos={{ foto: f.id, hacer: "principal" }} className="[&_button]:px-2 [&_button]:text-[15px]" />}
                  <FormAccion accion={cambiarFoto} boton="Borrar" variante="texto" confirmar="¿Borrar esta foto?" ocultos={{ foto: f.id, hacer: "borrar" }} className="[&_button]:px-2 [&_button]:text-[15px]" />
                </li>
              ))}
            </ul>
          )}
          <SubirFoto producto={p.id} nombre={p.nombre} variantes={p.variantes} />
        </Seccion>
      )}
      <EditorProducto key={p?.variantes.map((v) => v.id).join() ?? tipo} inicial={p} tipo={tipo} categorias={leer(categorias)} marcas={leer(marcas).map((m) => m.name)} />
    </div>
  );
}
