import type { Metadata } from "next";
import Link from "next/link";
import { TicketPercent } from "lucide-react";
import { Encabezado, Lista } from "@/components/admin/campos";
import { BotonEnlace, EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cupones" };
export const instant = false;

export default async function Cupones() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("coupons").select("id, code, type, value, min_subtotal_cents, max_uses, ends_at, is_active, coupon_redemptions(orders(status))").order("starts_at", { ascending: false }).limit(200));
  return (
    <div className="space-y-6">
      <Encabezado titulo="Cupones"><BotonEnlace href="/admin/cupones/nuevo">Nuevo cupón</BotonEnlace></Encabezado>
      <p className="text-[15px] text-gris">No aplican a precios al por mayor.</p>
      {!filas.length ? <EstadoVacio icono={TicketPercent} titulo="Todavía no hay cupones" /> : (
        <Lista>{filas.map((c) => {
          const usos = c.coupon_redemptions.filter((r) => r.orders?.status !== "cancelado").length;
          return <li key={c.id}><Link href={`/admin/cupones/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 hover:bg-suave"><span><strong className="block">{c.code}</strong><span className="text-sm text-gris">{c.type === "porcentaje" ? `${c.value}% de descuento` : c.type === "monto" ? `${dinero(c.value)} de descuento` : "Envío gratis"}{c.min_subtotal_cents > 0 && ` desde ${dinero(c.min_subtotal_cents)}`}. Usado {usos}{c.max_uses && ` de ${c.max_uses}`}{c.ends_at && `. Hasta ${fechaHora(c.ends_at)}`}</span></span><Etiqueta tono={c.is_active ? "exito" : "neutro"}>{c.is_active ? "Activo" : "Inactivo"}</Etiqueta></Link></li>;
        })}</Lista>
      )}
    </div>
  );
}
