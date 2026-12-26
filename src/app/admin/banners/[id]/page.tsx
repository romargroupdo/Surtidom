import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { borrarBanner, guardarBanner } from "@/acciones/panel/ajustes";
import { CampoImagen } from "@/components/admin/campo-imagen";
import { Casilla, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { FormAccion } from "@/components/admin/formulario";
import { BOTONES, PAGINAS } from "@/lib/opciones";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaId, paraCampoFecha } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Banner" };
export const instant = false;

export default async function Banner({ params }: PageProps<"/admin/banners/[id]">) {
  await exigirRol("admin");
  const { id } = await params;
  const db = await clienteSesion();
  const categorias = (await db.from("categories").select("slug, name").order("sort_order")).data ?? [];
  const b = esquemaId.safeParse(id).success ? (await db.from("banners").select("*").eq("id", id).maybeSingle()).data : null;
  if (!b && id !== "nuevo") notFound();
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/banners", texto: "Banners" }} titulo={b?.title ?? "Nuevo banner"} />
      <Seccion titulo="Contenido">
        <FormAccion accion={guardarBanner} boton="Guardar banner" ocultos={{ id: b?.id ?? "" }}>
          <div className="grid gap-4 xl:grid-cols-2"><Entrada name="titulo" etiqueta="Título" defaultValue={b?.title} maxLength={80} /><Entrada name="texto" etiqueta="Texto (opcional)" defaultValue={b?.body} maxLength={160} /></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <EntradaLista opciones={BOTONES} name="boton" etiqueta="Texto del botón (opcional)" defaultValue={b?.button_label} maxLength={30} /><EntradaLista opciones={[...PAGINAS, ...categorias.map((c) => ({ valor: `/categorias/${c.slug}`, detalle: c.name }))]} name="enlace" etiqueta="Abre" defaultValue={b?.link ?? "/categorias"} ayuda="Por ejemplo: /categorias/cables" />
            <Selector name="tono" etiqueta="Fondo" defaultValue={b?.tone ?? "amarillo"}><option value="amarillo">Amarillo</option><option value="negro">Negro</option></Selector><Entrada name="orden" etiqueta="Orden" inputMode="numeric" defaultValue={b?.sort_order ?? 10} />
            <Entrada name="desde" etiqueta="Desde (opcional)" type="datetime-local" defaultValue={paraCampoFecha(b?.starts_at)} /><Entrada name="hasta" etiqueta="Hasta (opcional)" type="datetime-local" defaultValue={paraCampoFecha(b?.ends_at)} />
          </div>
          <CampoImagen />
          {b?.image_path && <Casilla name="quitarImagen" etiqueta="Quitar la imagen actual" />}
          <Casilla name="activo" etiqueta="Visible en el inicio" defaultChecked={b?.is_active ?? true} />
          {b?.is_example && <Casilla name="ejemplo" etiqueta="Sigue siendo EJEMPLO. Quita la marca si ya es tuyo; si no, se borra con los demás ejemplos." defaultChecked />}
        </FormAccion>
      </Seccion>
      {b && <FormAccion accion={borrarBanner} boton="Borrar banner" variante="borde" confirmar="¿Borrar este banner? No se puede deshacer." ocultos={{ id: b.id }} />}
    </div>
  );
}
