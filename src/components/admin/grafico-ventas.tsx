"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { Alternar } from "@/components/admin/barras";
import { cx } from "@/components/ui/basicos";
import { dinero } from "@/lib/formato";
import { marcas, pesosCortos, type Medida, type Tramo } from "@/lib/tablero";

const MEDIDAS: [Medida, string][] = [["total", "Ventas"], ["ganancia", "Ganancia"], ["pedidos", "Pedidos"]];

/** Línea del período contra el anterior. El dibujo se estira con la tarjeta; los textos van aparte para no deformarse. */
export function GraficoVentas({ tramos, actual, anterior }: { tramos: Tramo[]; actual: string; anterior: string }) {
  const [medida, setMedida] = useState<Medida>("total");
  const [elegido, setElegido] = useState<number | null>(null);
  const n = tramos.length, ver = (v: number) => (medida === "pedidos" ? String(v) : dinero(v));
  const ahora = tramos.map((t) => t.ahora[medida]), antes = tramos.map((t) => t.antes?.[medida] ?? null);
  const todos = [...ahora, ...antes.filter((v) => v !== null)];
  const eje = marcas(Math.min(...todos), Math.max(...todos), medida === "pedidos"), min = eje[0], max = eje[eje.length - 1];
  const x = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100), y = (v: number) => 100 - ((v - min) / (max - min)) * 100;
  const camino = (vs: (number | null)[]) => vs.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`])).join(" L");
  const cuantas = Math.min(n, 5), rotulos = [...new Set(Array.from({ length: cuantas }, (_, k) => (cuantas === 1 ? 0 : Math.round((k * (n - 1)) / (cuantas - 1)))))];
  const apuntar = (e: PointerEvent<HTMLDivElement>) => {
    const c = e.currentTarget.getBoundingClientRect();
    setElegido(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - c.left) / c.width) * (n - 1)))));
  };
  const tecla = (e: KeyboardEvent) => {
    const i = elegido ?? n - 1, a = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setElegido(null);
    if (a === undefined) return;
    e.preventDefault();
    setElegido(Math.max(0, Math.min(n - 1, a)));
  };
  const i = elegido ?? n - 1, t = tramos[i];
  const nombre = MEDIDAS.find(([k]) => k === medida)![1];
  return (
    <div className="space-y-4">
      <Alternar etiqueta="Qué ver en el gráfico" valor={medida} opciones={MEDIDAS} alCambiar={setMedida} />
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-5 bg-tinta" />{actual}</li>
        <li className="flex items-center gap-2 text-gris"><span aria-hidden className="h-0.5 w-5 bg-campo" />{anterior}</li>
      </ul>
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
        <div aria-hidden className="relative h-56 text-right text-sm tabular-nums text-gris sm:h-72">
          {/* El rótulo más largo, invisible, reserva el ancho de la columna */}
          <span className="invisible block h-0">{eje.map((v) => (medida === "pedidos" ? String(v) : pesosCortos(v, max))).reduce((a, b) => (b.length > a.length ? b : a))}</span>
          {eje.map((v) => <span key={v} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(v)}%` }}>{medida === "pedidos" ? v : pesosCortos(v, max)}</span>)}
        </div>
        <div role="slider" tabIndex={0} aria-label={`${nombre} por tramo. Usa las flechas para recorrerlo.`} aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1}
          aria-valuetext={`${t.largo}: ${ver(ahora[i])}${antes[i] === null ? "" : `. Antes: ${ver(antes[i])}`}`}
          onPointerMove={apuntar} onPointerDown={apuntar} onPointerLeave={(e) => { if (e.pointerType === "mouse") setElegido(null); }} onBlur={() => setElegido(null)} onKeyDown={tecla}
          className="relative h-56 touch-pan-y select-none rounded-sm sm:h-72">
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {eje.map((v) => <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-campo" : "stroke-borde"} vectorEffect="non-scaling-stroke" />)}
            {n > 1 && <>
              <path d={`M${x(0)},${y(0)} L${camino(ahora)} L${x(n - 1)},${y(0)}Z`} className="fill-amarillo/30" />
              <path d={`M${camino(antes)}`} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-campo" vectorEffect="non-scaling-stroke" />
              <path d={`M${camino(ahora)}`} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="stroke-tinta" vectorEffect="non-scaling-stroke" />
            </>}
          </svg>
          {elegido !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-tinta/40" style={{ left: `${x(i)}%` }} />}
          {antes[i] !== null && (elegido !== null || n === 1) && <span aria-hidden className="absolute size-2.5 -translate-1/2 rounded-full bg-campo ring-2 ring-white" style={{ left: `${x(i)}%`, top: `${y(antes[i])}%` }} />}
          <span aria-hidden className="absolute size-3 -translate-1/2 rounded-full bg-tinta ring-2 ring-white" style={{ left: `${x(i)}%`, top: `${y(ahora[i])}%` }} />
          {elegido !== null && (
            <div aria-hidden className="pointer-events-none absolute top-0 z-10 w-44 rounded-xl border border-borde bg-white p-3 text-sm shadow-lg"
              style={{ left: x(i) > 50 ? `max(0px, ${x(i)}% - 10px - 11rem)` : `min(${x(i)}% + 10px, 100% - 11rem)` }}>
              <p className="text-gris first-letter:uppercase">{t.largo}</p>
              <p className="mt-1 flex items-center gap-2 text-base font-bold"><span className="h-0.5 w-3 shrink-0 bg-tinta" />{ver(ahora[i])}</p>
              {antes[i] !== null && <p className="flex items-center gap-2"><span className="h-0.5 w-3 shrink-0 bg-campo" />{ver(antes[i])}<span className="text-gris">antes</span></p>}
            </div>
          )}
        </div>
        <div aria-hidden className="relative col-start-2 mt-2 h-5 text-sm text-gris">
          {rotulos.map((k, j) => <span key={k} className={cx("absolute whitespace-nowrap", rotulos.length === 5 && j % 2 === 1 && "max-sm:hidden", n > 1 && k === 0 ? "" : n > 1 && k === n - 1 ? "-translate-x-full" : "-translate-x-1/2")} style={{ left: `${x(k)}%` }}>{tramos[k].corto}</span>)}
        </div>
      </div>
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] underline underline-offset-4">Ver los datos en una tabla</summary>
        <div className="mt-2 max-h-96 overflow-auto" tabIndex={0} role="region" aria-label="Datos del gráfico">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="sticky top-0 bg-white"><tr className="border-b border-borde"><th scope="col" className="py-2 pr-3 text-left font-semibold">Fecha</th><th scope="col" className="py-2 pr-3 font-semibold">{nombre}</th><th scope="col" className="py-2 font-semibold">Antes</th></tr></thead>
            <tbody>{tramos.map((f, k) => <tr key={k} className="border-b border-borde"><th scope="row" className="py-2 pr-3 text-left font-normal first-letter:uppercase">{f.largo}</th><td className="py-2 pr-3">{ver(ahora[k])}</td><td className="py-2 text-gris">{antes[k] === null ? "No aplica" : ver(antes[k])}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
