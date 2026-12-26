import { z } from "zod";
import { comoEnvio, secretoJuyendo, sincronizar } from "@/lib/juyendo";
import { firmaValida } from "@/lib/juyendo-datos";

const responder = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const esquema = z.looseObject({ id: z.string().min(1).max(100), tipo: z.string(), datos: z.looseObject({ envio: z.unknown().optional(), motivo: z.string().nullish() }) });

/** Avisos de Juyendo. Nada se cree sin la firma; un aviso repetido no se aplica dos veces. */
export async function POST(req: Request) {
  const secreto = secretoJuyendo();
  if (!secreto) return responder(404);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return responder(413);
  const cuerpo = await req.text();
  if (!firmaValida(secreto, req.headers.get("juyendo-firma"), cuerpo)) return responder(400);
  let json: unknown;
  try { json = JSON.parse(cuerpo); } catch { return responder(400); }
  const a = esquema.safeParse(json);
  if (!a.success) return responder(400);
  const { id, tipo, datos } = a.data;
  if (!["envio.creado", "envio.estado_actualizado", "envio.rechazado"].includes(tipo)) return responder(200);
  const e = comoEnvio(datos.envio);
  if (!e.success) { console.error("Aviso de Juyendo no reconocido", tipo); return responder(422); }
  try {
    await sincronizar(tipo === "envio.rechazado" ? { ...e.data, confirmacion: "rechazado" } : e.data, { evento: id, motivo: datos.motivo ?? undefined });
    return responder(200); // también si el envío no es de esta tienda
  } catch (error) {
    console.error("Aviso de Juyendo", error instanceof Error ? error.message : "error");
    return responder(500); // Juyendo lo reintenta
  }
}
