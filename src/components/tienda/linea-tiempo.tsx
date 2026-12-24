import { Check, X } from "lucide-react";
import { cx } from "@/components/ui/basicos";
import { ESTADO_PEDIDO, fechaHora } from "@/lib/formato";

type Estado = keyof typeof ESTADO_PEDIDO;
const NORMAL: Estado[] = ["confirmado", "preparando", "despachado", "en_camino", "entregado"];

/** Lo que ya pasó, con fecha y hora, y lo que falta en gris. */
export function LineaTiempo({ historial }: { historial: { estado: Estado; fecha: string; nota?: string | null }[] }) {
  const ultimo = historial.at(-1)?.estado;
  const cerrado = ultimo === "cancelado" || ultimo === "devuelto" || ultimo === "entregado";
  const faltan = cerrado ? [] : ultimo === "intento_fallido" ? (["en_camino", "entregado"] as Estado[]) : NORMAL.slice(NORMAL.indexOf(ultimo ?? "recibido") + 1);
  return (
    <ol className="text-[15px]">
      {historial.map((h, i) => {
        const actual = i === historial.length - 1, malo = h.estado === "cancelado" || h.estado === "intento_fallido" || h.estado === "devuelto";
        return (
          <li key={i} aria-current={actual ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0">
            {(!actual || faltan.length > 0) && <span aria-hidden className={cx("absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5", actual ? "bg-borde" : "bg-tinta")} />}
            <span aria-hidden className={cx("grid size-7 shrink-0 place-items-center rounded-full", malo ? "bg-error text-white" : actual ? "bg-amarillo text-tinta" : "bg-tinta text-white")}>{malo ? <X className="size-4" /> : <Check className="size-4" />}</span>
            <div className="min-w-0"><p className="font-semibold">{ESTADO_PEDIDO[h.estado]}</p><p className="text-gris">{fechaHora(h.fecha)}</p>{h.nota && <p>{h.nota}</p>}</div>
          </li>
        );
      })}
      {faltan.map((e, i) => (
        <li key={e} className="relative flex gap-4 pb-6 text-gris last:pb-0">
          {i < faltan.length - 1 && <span aria-hidden className="absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 bg-borde" />}
          <span aria-hidden className="size-7 shrink-0 rounded-full border-2 border-borde bg-white" /><p className="pt-0.5">{ESTADO_PEDIDO[e]}<span className="sr-only">, pendiente</span></p>
        </li>
      ))}
    </ol>
  );
}
export function Guia({ empresa, numero, enlace }: { empresa: string | null; numero: string | null; enlace: string | null }) {
  if (!empresa && !numero && !enlace) return null;
  return (
    <div className="rounded-2xl bg-suave p-4 text-[15px]">
      {empresa && <p>Empresa de envío: <strong>{empresa}</strong></p>}
      {numero && <p className="break-all">Número de guía: <strong>{numero}</strong></p>}
      {enlace && <a href={enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">Rastrear en la empresa de envío</a>}
    </div>
  );
}
