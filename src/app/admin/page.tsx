import Link from "next/link";
import { Suspense } from "react";
import { Tablero } from "@/components/admin/tablero";
import { cx, Esqueleto } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const instant = false;
type Resumen = { atender: number; traslados: number; fallidos: number; devoluciones: number; por_agotarse: number; pagos?: number; negocios?: number };

export default async function PaginaResumen({ searchParams }: PageProps<"/admin">) {
  const { rol } = await exigirRol("admin", "almacen");
  const [s, r] = [await searchParams, leer(await (await clienteSesion()).rpc("panel_summary")) as unknown as Resumen];
  const datos: [string, number | undefined, string][] = [
    ["Pedidos por atender", r.atender, "/admin/pedidos?estado=atender"], ["Pagos por revisar", r.pagos, "/admin/pagos"], ["Negocios por aprobar", r.negocios, "/admin/negocios"],
    ["Traslados abiertos", r.traslados, "/admin/inventario/traslados"], ["Entregas fallidas", r.fallidos, "/admin/pedidos?estado=intento_fallido"],
    ["Devoluciones por revisar", r.devoluciones, "/admin/devoluciones"], ["Productos por agotarse", r.por_agotarse, "/admin/inventario?bajo=1"],
  ];
  // El administrador ve abajo su tablero: aquí solo lo que de verdad espera por alguien.
  const visibles = datos.filter(([, n]) => (rol === "admin" ? n : n !== undefined));
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Resumen</h1>
      <section aria-labelledby="pendiente" className="space-y-4">
        <h2 id="pendiente" className="text-xl font-bold">Por hacer</h2>
        {visibles.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{visibles.map(([t, n, h]) => <Dato key={h} titulo={t} valor={n ?? 0} href={h} />)}</div> : <p className="text-gris">No tienes nada pendiente.</p>}
      </section>
      {rol === "admin" && <Suspense fallback={<div role="status" className="space-y-4"><span className="sr-only">Cargando las ventas</span><Esqueleto className="h-40" /><Esqueleto className="h-80" /></div>}><Tablero desde={s.desde} hasta={s.hasta} /></Suspense>}
    </div>
  );
}
const Dato = ({ titulo, valor, href }: { titulo: string; valor: number; href: string }) => (
  <Link href={href} className={cx("rounded-tarjeta border p-4 sm:p-5", valor ? "border-tinta bg-amarillo hover:bg-[#f5c400]" : "border-borde hover:bg-suave")}>
    <p className={cx("text-[15px]", !valor && "text-gris")}>{titulo}</p>
    <p className="mt-1 font-titulo text-3xl font-bold">{valor}</p>
  </Link>
);
