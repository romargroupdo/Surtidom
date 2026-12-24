import Link from "next/link";
import { leer } from "@/lib/admin";
import { cx, Tarjeta } from "@/components/ui/basicos";
import { exigirRol } from "@/lib/auth";
import { dinero } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const instant = false;
type Resumen = {
  atender: number; traslados: number; fallidos: number; devoluciones: number; por_agotarse: number; pagos?: number; negocios?: number;
  ventas?: { periodo: string; pedidos: number; total: number; ganancia: number; sin_costo: number }[];
};

export default async function PaginaResumen() {
  await exigirRol("admin", "almacen");
  const r = leer(await (await clienteSesion()).rpc("panel_summary")) as unknown as Resumen;
  const faltaCosto = r.ventas?.at(-1)?.sin_costo ?? 0;
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Resumen</h1>
      {r.ventas && (
        <section aria-labelledby="ventas" className="space-y-4">
          <h2 id="ventas" className="text-xl font-bold">Ventas</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {r.ventas.map((v) => (
              <Tarjeta key={v.periodo}>
                <p className="text-gris">{v.periodo}</p>
                <p className="mt-1 font-titulo text-2xl font-bold xl:text-3xl">{dinero(v.total)}</p>
                <p className="mt-2 text-[15px]">{v.pedidos} {v.pedidos === 1 ? "pedido" : "pedidos"}</p>
                <p className={cx("text-[15px] font-semibold", v.ganancia < 0 ? "text-error" : "text-exito")}>Ganancia: {dinero(v.ganancia)}</p>
              </Tarjeta>
            ))}
          </div>
          <p className="text-sm text-gris">Pedidos confirmados, sin cancelados ni devueltos. Ganancia = venta sin ITBIS, menos costo, envío que pagas tú y comisiones.</p>
          {faltaCosto > 0 && <p className="text-[15px] font-medium text-error">{faltaCosto} {faltaCosto === 1 ? "pedido del mes tiene" : "pedidos del mes tienen"} artículos sin costo registrado: la ganancia real es menor.</p>}
        </section>
      )}
      <section aria-labelledby="pendiente" className="space-y-4">
        <h2 id="pendiente" className="text-xl font-bold">Por hacer</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Dato titulo="Pedidos por atender" valor={r.atender} href="/admin/pedidos?estado=atender" />
          {r.pagos !== undefined && <Dato titulo="Pagos por revisar" valor={r.pagos} href="/admin/pagos" />}
          {r.negocios !== undefined && <Dato titulo="Negocios por aprobar" valor={r.negocios} href="/admin/negocios" />}
          <Dato titulo="Traslados abiertos" valor={r.traslados} href="/admin/inventario/traslados" />
          <Dato titulo="Entregas fallidas" valor={r.fallidos} href="/admin/pedidos?estado=intento_fallido" />
          <Dato titulo="Devoluciones por revisar" valor={r.devoluciones} href="/admin/devoluciones" />
          <Dato titulo="Productos por agotarse" valor={r.por_agotarse} href="/admin/inventario?bajo=1" />
        </div>
      </section>
    </div>
  );
}
const Dato = ({ titulo, valor, href }: { titulo: string; valor: number; href: string }) => (
  <Link href={href} className={cx("rounded-tarjeta border p-4 sm:p-5", valor ? "border-tinta bg-amarillo hover:bg-[#f5c400]" : "border-borde hover:bg-suave")}>
    <p className={cx("text-[15px]", !valor && "text-gris")}>{titulo}</p>
    <p className="mt-1 font-titulo text-3xl font-bold">{valor}</p>
  </Link>
);
