import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { Buscar, Encabezado, Lista, Paginas, Pildoras } from "@/components/admin/campos";
import { EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { buscable, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora, telefono } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Clientes" };
export const instant = false;

export default async function Clientes({ searchParams }: PageProps<"/admin/clientes">) {
  await exigirRol("admin");
  const s = await searchParams, q = buscable(uno(s.q)), n = pagina(s.pagina), ver = s.ver === "rechazos" ? "rechazos" : "";
  let c = (await clienteSesion()).from("profiles").select("id, full_name, phone, cod_blocked, rejected_deliveries, created_at", { count: "exact" });
  if (ver) c = c.gt("rejected_deliveries", 0);
  if (q) c = c.or([`full_name.ilike.%${q}%`, ...(q.replace(/\D/g, "") ? [`phone.ilike.%${q.replace(/\D/g, "")}%`] : [])].join(","));
  const r = await c.order("created_at", { ascending: false }).range((n - 1) * PAGINA, n * PAGINA - 1), filas = leer(r);
  return (
    <div className="space-y-5">
      <Encabezado titulo="Clientes" />
      <p className="text-[15px] text-gris">Cuentas registradas. A quien compra como invitado lo encuentras en Pedidos por su teléfono.</p>
      <Buscar base="/admin/clientes" valor={q} etiqueta="Nombre o teléfono" otros={{ ver }} />
      <Pildoras etiqueta="Ver" base="/admin/clientes" clave="ver" valor={ver} opciones={[["", "Todos"], ["rechazos", "Con entregas rechazadas"]]} otros={{ q }} />
      {!filas.length ? <EstadoVacio icono={Users} titulo="No encontramos clientes" /> : (
        <Lista>{filas.map((p) => (
          <li key={p.id}><Link href={`/admin/clientes/${p.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-suave">
            <span><span className="block font-medium">{p.full_name || "Sin nombre"}</span><span className="text-sm text-gris">{p.phone ? telefono(p.phone) : "Sin teléfono"}. Desde {fechaHora(p.created_at)}</span></span>
            <span className="flex flex-wrap gap-1.5">{p.rejected_deliveries > 0 && <Etiqueta>{p.rejected_deliveries} {p.rejected_deliveries === 1 ? "rechazo" : "rechazos"}</Etiqueta>}{p.cod_blocked && <Etiqueta tono="error">Sin pago al recibir</Etiqueta>}</span>
          </Link></li>
        ))}</Lista>
      )}
      <Paginas base="/admin/clientes" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ q, ver }} />
    </div>
  );
}
