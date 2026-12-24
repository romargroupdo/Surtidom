import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { Buscar, Encabezado, Lista, Paginas, Pildoras } from "@/components/admin/campos";
import { EstadoPedido } from "@/components/admin/estado";
import { EstadoVacio, Etiqueta } from "@/components/ui/basicos";
import { almacenes, buscable, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, ESTADO_PEDIDO, fechaHora, telefono } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pedidos" };
export const instant = false;
type Estado = keyof typeof ESTADO_PEDIDO;
const ATENDER: Estado[] = ["recibido", "confirmado", "preparando"];

export default async function Pedidos({ searchParams }: PageProps<"/admin/pedidos">) {
  await exigirRol("admin", "almacen");
  const s = await searchParams;
  const pedida = uno(s.estado);
  const estado = pedida === "atender" || pedida in ESTADO_PEDIDO ? pedida : "";
  const q = buscable(uno(s.q)), n = pagina(s.pagina), lista = await almacenes();
  const almacen = lista.some((a) => a.id === s.almacen) ? uno(s.almacen) : "";

  let c = (await clienteSesion()).from("orders")
    .select("id, number, status, created_at, contact_name, contact_phone, total_cents, needs_transfer, price_kind, municipalities(name), warehouses(name)", { count: "exact" });
  if (estado === "atender") c = c.in("status", ATENDER);
  else if (estado) c = c.eq("status", estado as Estado);
  if (almacen) c = c.eq("warehouse_id", almacen);
  if (q) c = c.or([`number.ilike.%${q}%`, `contact_name.ilike.%${q}%`, ...(q.replace(/\D/g, "") ? [`contact_phone.ilike.%${q.replace(/\D/g, "")}%`] : [])].join(","));
  const r = await c.order("created_at", { ascending: false }).range((n - 1) * PAGINA, n * PAGINA - 1);
  const filas = leer(r);
  return (
    <div className="space-y-5">
      <Encabezado titulo="Pedidos" />
      <Buscar base="/admin/pedidos" valor={q} etiqueta="Número, nombre o teléfono" otros={{ estado, almacen }} />
      <Pildoras etiqueta="Estado" base="/admin/pedidos" clave="estado" valor={estado} otros={{ q, almacen }} opciones={[["", "Todos"], ["atender", "Por atender"], ...Object.entries(ESTADO_PEDIDO)]} />
      <Pildoras etiqueta="Almacén" base="/admin/pedidos" clave="almacen" valor={almacen} otros={{ q, estado }} opciones={[["", "Todos los almacenes"], ...lista.map((a): [string, string] => [a.id, a.name])]} />
      {!filas.length ? <EstadoVacio icono={ClipboardList} titulo="No hay pedidos aquí" /> : (
        <Lista>
          {filas.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/pedidos/${o.number}`} className="grid gap-x-4 gap-y-1 px-4 py-4 hover:bg-suave sm:grid-cols-[1fr_auto] sm:px-5">
                <span className="flex flex-wrap items-center gap-2"><strong className="font-titulo text-lg">{o.number}</strong><EstadoPedido estado={o.status} />{o.price_kind === "mayor" && <Etiqueta>Al por mayor</Etiqueta>}{o.needs_transfer && <Etiqueta tono="error">Falta traslado</Etiqueta>}</span>
                <strong className="sm:text-right">{dinero(o.total_cents)}</strong>
                <span className="text-[15px]">{o.contact_name}, {telefono(o.contact_phone)}</span>
                <span className="text-sm text-gris sm:text-right">{fechaHora(o.created_at)}</span>
                <span className="text-sm text-gris">{o.municipalities?.name}. Sale de {o.warehouses?.name}</span>
              </Link>
            </li>
          ))}
        </Lista>
      )}
      <Paginas base="/admin/pedidos" pagina={n} total={r.count ?? 0} por={PAGINA} otros={{ q, estado, almacen }} />
    </div>
  );
}
