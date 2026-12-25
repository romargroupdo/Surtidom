import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { agregarEspecial, quitarEspecial, revisarNegocio } from "@/acciones/panel/ajustes";
import { Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { PrecioEspecial } from "@/components/admin/precio-especial";
import { FormAccion } from "@/components/admin/formulario";
import { Etiqueta } from "@/components/ui/basicos";
import { MOTIVOS_NEGOCIO } from "@/lib/opciones";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, fechaHora, telefono } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Negocio" };
export const instant = false;

export default async function Negocio({ params }: PageProps<"/admin/negocios/[id]">) {
  await exigirRol("admin");
  const { id } = await params;
  if (!esquemaId.safeParse(id).success) notFound();
  const db = await clienteSesion();
  const [n, p] = await Promise.all([
    db.from("businesses").select("user_id, name, tax_id, phone, address, business_type, status, review_note, reviewed_at").eq("id", id).maybeSingle(),
    db.from("business_prices").select("id, price_cents, starts_at, ends_at, product_variants(name, sku, price_cents, products(name))").eq("business_id", id).order("starts_at", { ascending: false }),
  ]);
  const b = n.data ?? notFound(), precios = leer(p);
  const decidir = (estado: string, texto: string) => (
    <details><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium text-error">{texto}</summary>
      <FormAccion className="pt-3" accion={revisarNegocio} boton={texto} variante="negro" ocultos={{ negocio: id, estado }}><EntradaLista opciones={MOTIVOS_NEGOCIO} name="nota" etiqueta="Motivo" maxLength={300} ayuda="El negocio lo verá en su cuenta." /></FormAccion></details>
  );
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/negocios", texto: "Negocios" }} titulo={b.name} />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Seccion titulo="Datos del negocio">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">{([["RNC o cédula", b.tax_id], ["Tipo", b.business_type], ["Teléfono", telefono(b.phone)], ["Dirección", b.address]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-gris">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl>
          <Link href={`/admin/clientes/${b.user_id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Ver cuenta y pedidos</Link>
        </Seccion>
        <Seccion titulo="Aprobación">
          <p><Etiqueta tono={b.status === "aprobado" ? "exito" : b.status === "pendiente" ? "amarillo" : "error"}>{{ pendiente: "Pendiente", aprobado: "Aprobado", rechazado: "Rechazado", suspendido: "Suspendido" }[b.status]}</Etiqueta></p>
          {b.review_note && <p className="text-[15px]">Motivo: {b.review_note}</p>}
          {b.reviewed_at && <p className="text-sm text-gris">Revisado el {fechaHora(b.reviewed_at)}</p>}
          {b.status !== "aprobado" && <FormAccion accion={revisarNegocio} boton="Aprobar negocio" confirmar="Verá los precios al por mayor desde este momento." ocultos={{ negocio: id, estado: "aprobado" }} />}
          {b.status === "pendiente" && decidir("rechazado", "Rechazar solicitud")}
          {b.status === "aprobado" && decidir("suspendido", "Suspender negocio")}
        </Seccion>
      </div>
      <Seccion titulo="Precios especiales">
        <p className="text-[15px] text-gris">Tienen prioridad sobre las escalas y aplican desde la cantidad mínima del producto. Nunca cobra más que el precio al detalle vigente.</p>
        {precios.length > 0 && <ul className="divide-y divide-borde">{precios.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[15px]">
            <span><strong>{x.product_variants?.products?.name}, {x.product_variants?.name}</strong><span className="block text-sm text-gris">{x.product_variants?.sku}. Desde {fechaHora(x.starts_at)}{x.ends_at && ` hasta ${fechaHora(x.ends_at)}`}</span><span>{dinero(x.price_cents)} (detalle {dinero(x.product_variants?.price_cents ?? 0)})</span></span>
            <FormAccion accion={quitarEspecial} boton="Quitar" variante="borde" confirmar="¿Quitar este precio especial?" ocultos={{ precio: x.id }} />
          </li>
        ))}</ul>}
        <FormAccion accion={agregarEspecial} boton="Agregar precio especial" variante="negro" limpiar ocultos={{ negocio: id }}>
          <div className="grid gap-4 sm:grid-cols-2"><PrecioEspecial /><Entrada name="desde" etiqueta="Desde (opcional)" type="datetime-local" /><Entrada name="hasta" etiqueta="Hasta (opcional)" type="datetime-local" /></div>
        </FormAccion>
      </Seccion>
    </div>
  );
}
