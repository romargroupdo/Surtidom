import type { Metadata } from "next";
import { guardarCategoria } from "@/acciones/panel/productos";
import { Casilla, Columnas, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { IconoCategoria, OPCIONES_ICONO } from "@/components/tienda/iconos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Categorías" };
export const instant = false;

export default async function Categorias() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("categories").select("id, name, icon, sort_order, is_active").order("sort_order"));
  const campos = (c?: (typeof filas)[number]) => (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_160px_100px]">
        <Entrada name="nombre" etiqueta="Nombre" defaultValue={c?.name} maxLength={60} />
        <Selector name="icono" etiqueta="Icono" defaultValue={c?.icon ?? "package"}>{OPCIONES_ICONO.map((i) => <option key={i.valor} value={i.valor}>{i.texto}</option>)}</Selector>
        <Entrada name="orden" etiqueta="Orden" inputMode="numeric" defaultValue={c?.sort_order ?? 50} />
      </div>
      <Casilla name="activa" etiqueta="Visible en la tienda" defaultChecked={c?.is_active ?? true} />
    </>
  );
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/productos", texto: "Productos" }} titulo="Categorías" />
      <p className="text-[15px] text-gris">En la tienda solo aparecen las que tienen productos activos.</p>
      <Seccion titulo="Nueva categoría"><FormAccion key={filas.length} accion={guardarCategoria} boton="Agregar categoría">{campos()}</FormAccion></Seccion>
      <Columnas ancho>
      {filas.map((c) => <Seccion key={c.id} titulo={<span className="flex items-center gap-2"><IconoCategoria nombre={c.icon} className="size-5" />{c.name}</span>}><FormAccion accion={guardarCategoria} boton="Guardar" variante="borde" ocultos={{ id: c.id }}>{campos(c)}</FormAccion></Seccion>)}
      </Columnas>
    </div>
  );
}
