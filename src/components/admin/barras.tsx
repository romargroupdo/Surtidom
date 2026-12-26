import type { ReactNode } from "react";
import { cx } from "@/components/ui/basicos";

export type Barra = { clave: string; nombre: string; valor: number; texto: string; detalle?: ReactNode };

/** Barras con su valor escrito siempre: el color nunca es la única señal. */
export function Barras({ filas, numeradas }: { filas: Barra[]; numeradas?: boolean }) {
  const max = Math.max(...filas.map((f) => f.valor), 1);
  const Caja = numeradas ? "ol" : "ul";
  return (
    <Caja className="space-y-4">
      {filas.map((f, i) => (
        <li key={f.clave} className="text-[15px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 font-medium">{numeradas && <span className="mr-2 text-gris">{i + 1}.</span>}{f.nombre}</span>
            <span className={cx("shrink-0 font-bold", f.valor < 0 && "text-error")}>{f.texto}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-3 bg-suave"><div className="h-full rounded-r bg-amarillo" style={{ width: `${Math.max(0, (f.valor / max) * 100)}%` }} /></div>
          {f.detalle && <p className="mt-1 text-sm text-gris">{f.detalle}</p>}
        </li>
      ))}
    </Caja>
  );
}

export function Alternar<T extends string>({ etiqueta, valor, opciones, alCambiar }: { etiqueta: string; valor: T; opciones: [T, string][]; alCambiar: (v: T) => void }) {
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex max-w-full rounded-full bg-suave p-1">
      {opciones.map(([v, t]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => alCambiar(v)} className={cx("min-h-11 rounded-full px-4 text-[15px] font-medium", v === valor ? "bg-tinta text-white" : "hover:bg-borde")}>{t}</button>)}
    </div>
  );
}
