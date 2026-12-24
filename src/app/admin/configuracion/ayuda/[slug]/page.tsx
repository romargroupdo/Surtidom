import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardarAyuda } from "@/acciones/panel/ajustes";
import { Area, Casilla, Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Texto de ayuda" };
export const instant = false;

export default async function Ayuda({ params }: PageProps<"/admin/configuracion/ayuda/[slug]">) {
  await exigirRol("admin");
  const p = (await (await clienteSesion()).from("help_pages").select("*").eq("slug", (await params).slug).maybeSingle()).data ?? notFound();
  return (
    <div className="max-w-3xl space-y-6">
      <Encabezado volver={{ href: "/admin/configuracion", texto: "Configuración" }} titulo={p.title} />
      <Seccion titulo="Contenido">
        <FormAccion accion={guardarAyuda} boton="Guardar página" ocultos={{ slug: p.slug }}>
          <Entrada name="titulo" etiqueta="Título" defaultValue={p.title} maxLength={80} /><Area name="contenido" etiqueta="Texto" rows={16} defaultValue={p.content} ayuda="Deja una línea vacía entre párrafos." />
          <Casilla name="listo" etiqueta="Ya lo revisé: quitar la marca BORRADOR" defaultChecked={!p.is_draft} />
        </FormAccion>
      </Seccion>
    </div>
  );
}
