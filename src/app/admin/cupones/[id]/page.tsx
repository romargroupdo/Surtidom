import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardarCupon } from "@/acciones/panel/ajustes";
import { Casilla, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { FormAccion } from "@/components/admin/formulario";
import { MONTOS, USOS } from "@/lib/opciones";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaId, paraCampoFecha, paraCampoPesos } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Cupón" };
export const instant = false;

export default async function Cupon({ params }: PageProps<"/admin/cupones/[id]">) {
  await exigirRol("admin");
  const { id } = await params;
  const c = esquemaId.safeParse(id).success ? (await (await clienteSesion()).from("coupons").select("*").eq("id", id).maybeSingle()).data : null;
  if (!c && id !== "nuevo") notFound();
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/cupones", texto: "Cupones" }} titulo={c?.code ?? "Nuevo cupón"} />
      <Seccion titulo="Datos del cupón">
        <FormAccion accion={guardarCupon} boton="Guardar cupón" ocultos={{ id: c?.id ?? "" }}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Entrada name="codigo" etiqueta="Código" defaultValue={c?.code} maxLength={30} autoCapitalize="characters" />
            <Selector name="tipo" etiqueta="Tipo" defaultValue={c?.type ?? "porcentaje"}><option value="porcentaje">Porcentaje</option><option value="monto">Monto en RD$</option><option value="envio_gratis">Envío gratis</option></Selector>
            <Entrada name="valor" etiqueta="Descuento" inputMode="decimal" defaultValue={c ? (c.type === "monto" ? paraCampoPesos(c.value) : c.type === "porcentaje" ? c.value : "") : ""} ayuda="10 es 10% o RD$ 10, según el tipo. Vacío en envío gratis." />
            <EntradaLista opciones={MONTOS(500, 1000, 2000, 3000, 5000)} name="minimo" etiqueta="Compra mínima (opcional)" inputMode="decimal" defaultValue={c?.min_subtotal_cents ? paraCampoPesos(c.min_subtotal_cents) : ""} />
            <EntradaLista opciones={USOS} name="usos" etiqueta="Usos en total (opcional)" inputMode="numeric" defaultValue={c?.max_uses ?? ""} /><EntradaLista opciones={USOS} name="porCliente" etiqueta="Usos por cliente" inputMode="numeric" defaultValue={c?.max_uses_per_customer ?? 1} />
            <Entrada name="desde" etiqueta="Desde (opcional)" type="datetime-local" defaultValue={paraCampoFecha(c?.starts_at)} /><Entrada name="hasta" etiqueta="Hasta (opcional)" type="datetime-local" defaultValue={paraCampoFecha(c?.ends_at)} />
          </div>
          <Casilla name="activo" etiqueta="Activo" defaultChecked={c?.is_active ?? true} />
        </FormAccion>
      </Seccion>
    </div>
  );
}
