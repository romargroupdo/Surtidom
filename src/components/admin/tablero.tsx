import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesColumn, Minus } from "lucide-react";
import { Barras } from "@/components/admin/barras";
import { direccion, Seccion } from "@/components/admin/campos";
import { GraficoVentas } from "@/components/admin/grafico-ventas";
import { MasVendidos } from "@/components/admin/mas-vendidos";
import { Aviso, cx, EstadoVacio, Tarjeta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { dinero } from "@/lib/formato";
import { CLIENTE, leerPeriodo, periodos, tasa } from "@/lib/reportes";
import { clienteSesion } from "@/lib/supabase/server";
import { anteriorDe, cambio, conOtras, porDiaSemana, textoRango, tramos, type Tablero as Datos } from "@/lib/tablero";

/** Solo para administradores: la base también lo comprueba. */
export async function Tablero({ desde, hasta }: { desde: unknown; hasta: unknown }) {
  const rapidos = periodos(), p = desde || hasta ? leerPeriodo(desde, hasta) : { ...rapidos.treinta, error: undefined }, antes = anteriorDe(p);
  const r = leer(await (await clienteSesion()).rpc("sales_dashboard", { p_from: p.desde, p_to: p.hasta, p_prev_from: antes.desde, p_prev_to: antes.hasta })) as unknown as Datos;
  const t = r.totales, b = r.anterior, media = (total: number, n: number) => (n ? Math.round(total / n) : 0);
  const semana = porDiaSemana(r.serie, p);
  const parte = (filas: { nombre: string; total: number; pedidos?: number }[]) => {
    const suma = filas.reduce((s, x) => s + x.total, 0);
    return filas.map((x) => ({ clave: x.nombre, nombre: x.nombre, valor: x.total, texto: dinero(x.total), detalle: `${suma ? tasa(x.total, suma) : "0%"} de la venta${x.pedidos === undefined ? "" : `, ${x.pedidos} ${x.pedidos === 1 ? "pedido" : "pedidos"}`}` }));
  };
  return (
    <section aria-labelledby="negocio" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="negocio" className="text-xl font-bold">Cómo va el negocio</h2>
        <Link href={direccion("/admin/reportes", { desde: p.desde, hasta: p.hasta })} className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Ver reporte completo</Link>
      </div>
      <nav aria-label="Período" className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
        {Object.values(rapidos).map((x) => {
          const activo = x.desde === p.desde && x.hasta === p.hasta;
          return <Link key={x.texto} scroll={false} href={direccion("/admin", { desde: x.desde, hasta: x.hasta })} aria-current={activo ? "true" : undefined} className={cx("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-medium", activo ? "bg-tinta text-white" : "bg-suave hover:bg-borde")}>{x.texto}</Link>;
        })}
      </nav>
      {p.error && <Aviso tipo="error">{p.error}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 min-[87.5rem]:grid-cols-4">
        <Cifra titulo="Ventas" valor={dinero(t.total)} cambio={cambio(t.total, b.total)} antes={dinero(b.total)} />
        <Cifra titulo="Ganancia" valor={dinero(t.ganancia)} negativa={t.ganancia < 0} cambio={cambio(t.ganancia, b.ganancia)} antes={dinero(b.ganancia)} />
        <Cifra titulo="Pedidos" valor={String(t.pedidos)} cambio={cambio(t.pedidos, b.pedidos)} antes={String(b.pedidos)} />
        <Cifra titulo="Compra promedio" valor={dinero(media(t.total, t.pedidos))} cambio={t.pedidos ? cambio(media(t.total, t.pedidos), media(b.total, b.pedidos)) : null} antes={dinero(media(b.total, b.pedidos))} />
      </div>
      <p className="text-sm text-gris">Se compara con {textoRango(antes)}{p.hasta === rapidos.hoy.hasta && ", hasta esta misma hora"}. Cuenta pedidos confirmados, sin cancelados ni devueltos. Ganancia = venta sin ITBIS, menos costo, envío que pagas tú y comisiones.</p>
      {t.sin_costo > 0 && <Aviso tipo="error">{t.sin_costo === 1 ? "Un pedido tiene" : `${t.sin_costo} pedidos tienen`} artículos sin costo registrado: la ganancia real es menor.</Aviso>}
      {!t.pedidos && !b.pedidos ? <EstadoVacio icono={ChartNoAxesColumn} titulo="Todavía no hay ventas en este período">Los gráficos aparecen cuando confirmes el primer pedido.</EstadoVacio> : (
        <>
          <Seccion titulo="Evolución"><GraficoVentas tramos={tramos(r, p, antes)} actual={textoRango(p)} anterior={textoRango(antes)} /></Seccion>
          {t.pedidos > 0 && (
            <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
              <div className="min-w-0 space-y-5">
                <Seccion titulo="Productos más vendidos"><MasVendidos productos={r.productos} /></Seccion>
                {semana.length > 0 && <Bloque titulo="Venta promedio por día de la semana"><Barras filas={semana.map((x) => ({ clave: x.nombre, nombre: x.nombre, valor: x.total, texto: dinero(x.total) }))} /></Bloque>}
              </div>
              <div className="min-w-0 space-y-5">
                <Bloque titulo="Venta por categoría" nota="Solo artículos, sin el envío."><Barras filas={parte(conOtras(r.categorias))} /></Bloque>
                <Bloque titulo="Quién te compra"><Barras filas={parte(r.clientes.filter((x) => x.pedidos).map((x) => ({ ...x, nombre: CLIENTE[x.nombre] })))} /></Bloque>
                <Bloque titulo="Dónde vendes"><Barras filas={parte(conOtras(r.zonas.filter((x) => x.pedidos)))} /></Bloque>
                <Bloque titulo="Cómo te pagan"><Barras filas={parte(r.metodos)} /></Bloque>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const Bloque = ({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) => <Seccion titulo={titulo}>{children}{nota && <p className="text-sm text-gris">{nota}</p>}</Seccion>;

function Cifra({ titulo, valor, negativa, cambio: c, antes }: { titulo: string; valor: string; negativa?: boolean; cambio: number | null; antes: string }) {
  const Icono = !c ? Minus : c > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Tarjeta>
      <p className="text-gris">{titulo}</p>
      <p className={cx("mt-1 font-titulo text-2xl font-bold", negativa && "text-error")}>{valor}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[15px]">
        {c !== null && <span className={cx("inline-flex items-center gap-1 font-semibold", c > 0 ? "text-exito" : c < 0 ? "text-error" : "text-gris")}><Icono aria-hidden className="size-4" />{c > 0 ? "Subió " : c < 0 ? "Bajó " : "Igual"}{c !== 0 && `${Math.abs(c).toLocaleString("en-US")}%`}</span>}
        <span className="text-gris">Antes: {antes}</span>
      </p>
    </Tarjeta>
  );
}
