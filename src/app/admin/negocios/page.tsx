import type { Metadata } from "next";
import Link from "next/link";
import { Store } from "lucide-react";
import { Buscar, Encabezado, Lista, Paginas, Pildoras } from "@/components/admin/campos";
import { EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { buscable, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora, telefono } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Negocios" };
export const instant = false;
const ESTADO = { pendiente: "Pendiente", aprobado: "Aprobado", rechazado: "Rechazado", suspendido: "Suspendido" } as const;

export default async function Negocios({ searchParams }: PageProps<"/admin/negocios">) {
  await exigirRol("admin");
  const s = await searchParams, q = buscable(uno(s.q)), n = pagina(s.pagina), pedido = uno(s.estado);
  const estado = pedido in ESTADO || pedido === "todos" ? pedido : "pendiente";
  let c = (await clienteSesion()).from("businesses").select("id, name, tax_id, phone, business_type, status, created_at", { count: "exact" });
  if (estado !== "todos") c = c.eq("status", estado as keyof typeof ESTADO);
  if (q) c = c.or(`name.ilike.%${q}%,tax_id.ilike.%${q.replaceAll("-", "")}%`);
  const r = await c.order("created_at", { ascending: false }).range((n - 1) * PAGINA, n * PAGINA - 1), filas = leer(r);
  return (
    <div className="space-y-5">
      <Encabezado titulo="Negocios" />
      <Buscar base="/admin/negocios" valor={q} etiqueta="Nombre, RNC o cédula" otros={{ estado }} />
      <Pildoras etiqueta="Estado" base="/admin/negocios" clave="estado" valor={estado} otros={{ q }} opciones={[["pendiente", "Por aprobar"], ["aprobado", "Aprobados"], ["rechazado", "Rechazados"], ["suspendido", "Suspendidos"], ["todos", "Todos"]]} />
      {!filas.length ? <EstadoVacio icono={Store} titulo={estado === "pendiente" ? "No hay negocios por aprobar" : "No encontramos negocios"} /> : (
        <Lista>{filas.map((b) => <li key={b.id}><Link href={`/admin/negocios/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-suave"><span><span className="block font-medium">{b.name}</span><span className="text-sm text-gris">{b.business_type}. {telefono(b.phone)}. Solicitó el {fechaHora(b.created_at)}</span></span><Etiqueta tono={b.status === "aprobado" ? "exito" : b.status === "pendiente" ? "amarillo" : "neutro"}>{ESTADO[b.status]}</Etiqueta></Link></li>)}</Lista>
      )}
      <Paginas base="/admin/negocios" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ q, estado }} />
    </div>
  );
}
