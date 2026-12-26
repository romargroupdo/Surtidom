import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Package } from "lucide-react";
import { BotonEnlace, EsqueletoPagina, EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { usuarioActual } from "@/lib/auth";
import { dineroCorto, ESTADO_PEDIDO, fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis pedidos" };

export default function Pedidos() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Mis pedidos</h1>
      <Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense>
    </div>
  );
}
async function Contenido() {
  const u = await usuarioActual();
  if (!u) {
    return <EstadoVacio icono={Package} titulo="Entra para ver tus pedidos" accion={<BotonEnlace href="/entrar?volver=/pedidos">Entrar</BotonEnlace>}>Si compraste como invitado, usa el enlace que recibiste o <Link href="/rastreo" className="font-semibold text-tinta underline underline-offset-4">rastrea tu pedido</Link>.</EstadoVacio>;
  }
  const { data, error } = await (await clienteSesion())
    .from("orders").select("number, status, created_at, total_cents, order_items(quantity)").eq("user_id", u.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error("No se pudieron leer los pedidos", { cause: error });
  if (!data.length) return <EstadoVacio icono={Package} titulo="Aún no tienes pedidos" accion={<BotonEnlace href="/categorias">Ver categorías</BotonEnlace>} />;
  return (
    <ul className="space-y-3">
      {data.map((o) => {
        const n = o.order_items.reduce((s, i) => s + i.quantity, 0);
        return (
          <li key={o.number}>
            <Link href={`/pedidos/${o.number}`} className="flex items-center gap-3 rounded-tarjeta border border-borde p-5 hover:bg-suave">
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-2"><strong className="font-titulo text-lg">{o.number}</strong><Etiqueta tono={o.status === "entregado" ? "exito" : o.status === "cancelado" || o.status === "devuelto" ? "neutro" : "amarillo"}>{ESTADO_PEDIDO[o.status]}</Etiqueta></span>
                <span className="block text-sm text-gris">{fechaHora(o.created_at)}, {n} {n === 1 ? "unidad" : "unidades"}</span>
                <span className="block font-semibold">{dineroCorto(o.total_cents)}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-gris" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
