import { dinero } from "@/lib/formato";

type Montos = { subtotal: number; descuento: number; envio: number; recargoPeso: number; itbis: number; total: number };
export function Totales({ q, pendiente }: { q: Montos; pendiente?: boolean }) {
  const fila = "flex justify-between gap-4";
  return (
    <dl className="space-y-2 text-[15px]">
      <div className={fila}><dt className="text-gris">Subtotal</dt><dd>{dinero(q.subtotal)}</dd></div>
      {q.descuento > 0 && <div className={fila}><dt className="text-gris">Descuento</dt><dd className="text-exito">{dinero(-q.descuento)}</dd></div>}
      <div className={fila}><dt className="text-gris">Envío</dt><dd className="text-right">{pendiente ? "Según tu dirección" : q.envio - q.recargoPeso === 0 ? "Gratis" : dinero(q.envio - q.recargoPeso)}</dd></div>
      {q.recargoPeso > 0 && <div className={fila}><dt className="text-gris">Recargo por peso</dt><dd>{dinero(q.recargoPeso)}</dd></div>}
      <div className={`${fila} border-t border-borde pt-3 font-titulo text-lg font-bold`}><dt>{pendiente ? "Total sin envío" : "Total"}</dt><dd data-testid="total-pedido">{dinero(q.total)}</dd></div>
      <div className={`${fila} text-sm text-gris`}><dt>ITBIS incluido</dt><dd>{dinero(q.itbis)}</dd></div>
    </dl>
  );
}
