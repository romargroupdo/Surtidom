import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { envioJuyendoDe, etiquetaJuyendo } from "@/lib/juyendo";
import { clienteSesion } from "@/lib/supabase/server";

/** Etiqueta de 4×6 en PDF. Pasa por aquí para que el token nunca llegue al navegador. */
export async function GET(_: Request, { params }: RouteContext<"/admin/pedidos/[numero]/etiqueta-juyendo">) {
  await exigirRol("admin", "almacen");
  const texto = (t: string, status: number) => new Response(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const [o] = leer(await (await clienteSesion()).from("orders").select("id").eq("number", (await params).numero).limit(1));
  const j = o && await envioJuyendoDe(o.id);
  if (!j?.code) return texto("Este pedido no tiene un envío confirmado en Juyendo.", 404);
  const r = await etiquetaJuyendo(j.code);
  if ("mensaje" in r) return texto(r.mensaje, 502);
  return new Response(r.pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${j.code}.pdf"`, "Cache-Control": "private, no-store" } });
}
