import { notFound } from "next/navigation";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { leerPeriodo, reporteCsv, TIPOS_REPORTE, type Reporte } from "@/lib/reportes";
import { clienteSesion } from "@/lib/supabase/server";

/** Descarga un reporte en CSV. La base vuelve a comprobar que es administrador. */
export async function GET(req: Request, { params }: RouteContext<"/admin/reportes/[tipo]">) {
  await exigirRol("admin");
  const pedido = (await params).tipo, tipo = TIPOS_REPORTE.find((t) => t === pedido) ?? notFound();
  const q = new URL(req.url).searchParams, p = leerPeriodo(q.get("desde"), q.get("hasta"));
  if (p.error) return new Response("Las fechas no son válidas.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const r = leer(await (await clienteSesion()).rpc("sales_report", { p_from: p.desde, p_to: p.hasta })) as unknown as Reporte;
  return new Response(reporteCsv(r, tipo), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="surtidom-${tipo}-${p.desde}-a-${p.hasta}.csv"`, "Cache-Control": "no-store" },
  });
}
