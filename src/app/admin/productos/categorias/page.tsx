import type { Metadata } from "next";
import { guardarCategoria } from "@/acciones/panel/productos";
import { Casilla, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Categorías" };
export const instant = false;
const ICONOS = { package: "Paquete", "plug-zap": "Cargador", cable: "Cable", shield: "Protección", headphones: "Audífonos", car: "Carro" };

export default async function Categorias() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("categories").select("id, name, icon, sort_order, is_active").order("sort_order"));
  const campos = (c?: (typeof filas)[number]) => (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_160px_100px]">
        <Entrada name="nombre" etiqueta="Nombre" defaultValue={c?.name} maxLength={60} />
        <Selector name="icono" etiqueta="Icono" defaultValue={c?.icon ?? "package"}>{Object.entries(ICONOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selector>
        <Entrada name="orden" etiqueta="Orden" inputMode="numeric" defaultValue={c?.sort_order ?? filas.length + 1} />
      </div>
      <Casilla name="activa" etiqueta="Visible en la tienda" defaultChecked={c?.is_active ?? true} />
    </>
  );
  return (
    <div className="max-w-3xl space-y-6">
      <Encabezado volver={{ href: "/admin/productos", texto: "Productos" }} titulo="Categorías" />
      {filas.map((c) => <Seccion key={c.id} titulo={c.name}><FormAccion accion={guardarCategoria} boton="Guardar" variante="borde" ocultos={{ id: c.id }}>{campos(c)}</FormAccion></Seccion>)}
      <Seccion titulo="Nueva categoría"><FormAccion key={filas.length} accion={guardarCategoria} boton="Agregar categoría">{campos()}</FormAccion></Seccion>
    </div>
  );
}
