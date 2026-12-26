import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChartNoAxesColumn, Download } from "lucide-react";
import { Columnas, direccion, Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { Aviso, Boton, cx, EstadoVacio, Tarjeta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, ESTADO_PEDIDO, fechaHora } from "@/lib/formato";
import { CLIENTE, leerPeriodo, periodos, tasa, type Reporte } from "@/lib/reportes";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reportes" };
export const instant = false;
const MAXIMO = 20;
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default async function Reportes({ searchParams }: PageProps<"/admin/reportes">) {
  await exigirRol("admin");
  const s = await searchParams, p = leerPeriodo(s.desde, s.hasta);
  const r = leer(await (await clienteSesion()).rpc("sales_report", { p_from: p.desde, p_to: p.hasta })) as unknown as Reporte;
  const t = r.totales, vacio = !t.pedidos && !t.despachados && !t.gasto_devueltos;
  const csv = (tipo: string) => direccion(`/admin/reportes/${tipo}`, { desde: p.desde, hasta: p.hasta });
  return (
    <div className="space-y-6">
      <Encabezado titulo="Reportes" />
      <nav aria-label="Período" className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
        {Object.values(periodos()).map((x) => {
          const activo = x.desde === p.desde && x.hasta === p.hasta;
          return <Link key={x.texto} href={direccion("/admin/reportes", { desde: x.desde, hasta: x.hasta })} aria-current={activo ? "true" : undefined} className={cx("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-medium", activo ? "bg-tinta text-white" : "bg-suave hover:bg-borde")}>{x.texto}</Link>;
        })}
      </nav>
      <form key={`${p.desde}${p.hasta}`} action="/admin/reportes" className="grid max-w-xl grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Entrada etiqueta="Desde" name="desde" type="date" defaultValue={p.desde} required />
        <Entrada etiqueta="Hasta" name="hasta" type="date" defaultValue={p.hasta} required />
        <Boton variante="negro" className="col-span-2 sm:col-span-1">Ver período</Boton>
      </form>
      {p.error && <Aviso tipo="error">{p.error}</Aviso>}
      {vacio ? <EstadoVacio icono={ChartNoAxesColumn} titulo="No hay ventas en este período">Los pedidos cuentan desde que los confirmas.</EstadoVacio> : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Tarjeta><p className="text-gris">Venta</p><p className="mt-1 font-titulo text-2xl font-bold xl:text-3xl">{dinero(t.total)}</p><p className="mt-2 text-[15px]">{cuantos(t.pedidos, "pedido", "pedidos")}</p></Tarjeta>
            <Tarjeta><p className="text-gris">Ganancia</p><p className={cx("mt-1 font-titulo text-2xl font-bold xl:text-3xl", t.ganancia < 0 ? "text-error" : "text-exito")}>{dinero(t.ganancia)}</p><p className="mt-2 text-[15px]">{t.total - t.itbis > 0 ? `${tasa(t.ganancia, t.total - t.itbis)} de la venta sin ITBIS` : "Sin ventas"}</p></Tarjeta>
            <Tarjeta><p className="text-gris">Tasa de rechazo</p><p className="mt-1 font-titulo text-2xl font-bold xl:text-3xl">{tasa(t.rechazados, t.despachados)}</p><p className="mt-2 text-[15px]">{t.rechazados} de {cuantos(t.despachados, "pedido despachado", "pedidos despachados")}</p></Tarjeta>
          </div>
          {t.sin_costo > 0 && <Aviso tipo="error">{t.sin_costo === 1 ? "Un pedido tiene" : `${t.sin_costo} pedidos tienen`} artículos sin costo registrado: la ganancia real es menor.</Aviso>}
          <Columnas>
          <Seccion titulo="Cómo sale la ganancia">
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-[15px]">
              {([["Venta con ITBIS", t.total], ["ITBIS", -t.itbis], ["Costo de los artículos", -t.costo], ["Envíos que pagaste", -t.envio], ["Comisiones", -t.comision]] as const).map(([a, b]) => <div key={a} className="contents"><dt>{a}</dt><dd className="text-right">{dinero(b || 0)}</dd></div>)}
              <dt className="border-t border-borde pt-2 font-bold">Ganancia</dt><dd className="border-t border-borde pt-2 text-right font-bold">{dinero(t.ganancia)}</dd>
            </dl>
            <p className="text-sm text-gris">Cuenta los pedidos confirmados, por la fecha en que se hicieron. No incluye cancelados ni devueltos.</p>
            {t.gasto_devueltos > 0 && <p className="text-[15px]">Aparte, gastaste {dinero(t.gasto_devueltos)} en envíos y comisiones de pedidos devueltos.</p>}
          </Seccion>

          <Bloque titulo="Por producto" csv={csv("productos")} total={r.productos.length} nota="Venta después de descuentos. Margen: venta sin ITBIS menos costo, antes de envíos y comisiones.">
            {r.productos.slice(0, MAXIMO).map((x) => <Fila key={x.sku} titulo={<>{x.producto}{x.variante !== "Única" && `, ${x.variante}`}</>} detalle={<>{cuantos(x.unidades, "unidad", "unidades")}{x.devueltas > 0 && `, ${cuantos(x.devueltas, "devuelta", "devueltas")}`}{x.sin_costo && <span className="font-medium text-error">, falta el costo</span>}</>} total={x.total} ganancia={x.margen} nombre="Margen" />)}
          </Bloque>
          </Columnas>
          <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
            {([["Por zona", "zonas", r.zonas], ["Por tipo de cliente", "clientes", r.clientes]] as const).map(([titulo, tipo, filas]) => (
              <Bloque key={tipo} titulo={titulo} csv={csv(tipo)} total={filas.length}>
                {filas.slice(0, MAXIMO).map((x) => <Fila key={x.nombre} titulo={tipo === "clientes" ? CLIENTE[x.nombre] : x.nombre} detalle={<>{cuantos(x.pedidos, "pedido", "pedidos")}<br />Rechazo: {tasa(x.rechazados, x.despachados)}</>} total={x.total} ganancia={x.ganancia} />)}
              </Bloque>
            ))}
          </div>
          <Bloque titulo="Ganancia por pedido" csv={csv("pedidos")} total={r.pedidos.length}>
            {r.pedidos.slice(0, MAXIMO).map((x) => <Fila key={x.numero} titulo={<Link href={`/admin/pedidos/${x.numero}`} className="-my-2.5 inline-flex min-h-11 items-center underline underline-offset-4">{x.numero}</Link>} detalle={<>{ESTADO_PEDIDO[x.estado]}, {fechaHora(x.fecha)}{x.sin_costo && <span className="font-medium text-error">, falta el costo</span>}</>} total={x.total} ganancia={x.ganancia} />)}
          </Bloque>
        </>
      )}
    </div>
  );
}

function Bloque({ titulo, csv, total, nota, children }: { titulo: string; csv: string; total: number; nota?: string; children: ReactNode }) {
  return (
    <Seccion titulo={titulo}>
      {total === 0 ? <p className="text-[15px] text-gris">No hay ventas en este período.</p> : (
        <>
          <ul className="divide-y divide-borde">{children}</ul>
          {total > MAXIMO && <p className="text-[15px] text-gris">Ves {MAXIMO} de {total}. El CSV los trae todos.</p>}
          {nota && <p className="text-sm text-gris">{nota}</p>}
          <a href={csv} download aria-label={`Exportar CSV, ${titulo.toLowerCase()}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-campo px-5 text-[15px] font-medium hover:bg-suave"><Download aria-hidden className="size-4" /> Exportar CSV</a>
        </>
      )}
    </Seccion>
  );
}
const Fila = ({ titulo, detalle, total, ganancia, nombre = "Ganancia" }: { titulo: ReactNode; detalle: ReactNode; total: number; ganancia: number; nombre?: string }) => (
  <li className="flex items-start justify-between gap-4 py-3 text-[15px]">
    <div className="min-w-0"><p className="font-medium">{titulo}</p><p className="text-sm text-gris">{detalle}</p></div>
    <div className="shrink-0 text-right"><p className="font-bold">{dinero(total)}</p><p className={cx("text-sm", ganancia < 0 ? "text-error" : "text-exito")}>{nombre}: {dinero(ganancia)}</p></div>
  </li>
);
