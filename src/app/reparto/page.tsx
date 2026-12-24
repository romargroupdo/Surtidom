import Link from "next/link";
import { Bike, ChevronRight } from "lucide-react";
import { EstadoPedido } from "@/components/admin/estado";
import { EstadoVacio } from "@/components/ui/basicos";
import { dinero, fechaHora } from "@/lib/formato";
import { misEntregas } from "@/lib/reparto";

export const instant = false;

export default async function Reparto() {
  const { abiertas, hechas, enAlmacen } = await misEntregas();
  const total = abiertas.reduce((s, o) => s + o.cobrar, 0);
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold tracking-tight">Entregas de hoy</h1>
        <p className="mt-1 text-gris">{abiertas.length} por entregar{total > 0 && `. Por cobrar: ${dinero(total)}`}</p>
        {enAlmacen > 0 && <p className="text-gris">{enAlmacen} más en preparación en el almacén.</p>}</div>
      {!abiertas.length && <EstadoVacio icono={Bike} titulo="No tienes entregas pendientes" />}
      <ul className="space-y-3">
        {abiertas.map((o) => (
          <li key={o.id}><Link href={`/reparto/${o.number}`} className="flex items-center gap-3 rounded-tarjeta border border-borde p-5 hover:bg-suave">
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex flex-wrap items-center gap-2"><strong className="font-titulo text-lg">{o.number}</strong><EstadoPedido estado={o.status} /></span>
              <span className="block font-medium">{o.contact_name}</span><span className="block text-[15px]">{o.sector}, {o.municipalities?.name}</span>
              <span className="block text-[15px] font-semibold">{o.cobrar ? `Cobrar ${dinero(o.cobrar)}` : "Ya está pagado"}</span>
            </span><ChevronRight aria-hidden className="size-5 shrink-0 text-gris" />
          </Link></li>
        ))}
      </ul>
      {hechas.length > 0 && <section className="space-y-3"><h2 className="text-xl font-bold">Entregadas hoy</h2><ul className="divide-y divide-borde rounded-tarjeta border border-borde">{hechas.map((o) => <li key={o.id} className="px-5 py-3 text-[15px]"><strong>{o.number}</strong>. Recibió {o.shipments?.received_by}<span className="block text-sm text-gris">{fechaHora(o.updated_at)}</span></li>)}</ul></section>}
    </div>
  );
}
