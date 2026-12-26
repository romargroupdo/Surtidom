import "server-only";
import { randomUUID } from "node:crypto";
import { clienteSecreto } from "@/lib/supabase/server";

type Cubo = "productos" | "banners" | "entregas" | "comprobantes";
/** Mira los primeros bytes: el tipo que declara el navegador se puede falsificar. */
export function esArchivoValido(b: Uint8Array, conPdf = false) {
  const t = Buffer.from(b).toString("latin1");
  return t.startsWith("\xff\xd8\xff") || t.startsWith("\x89PNG\r\n") || (conPdf && t.startsWith("%PDF-")) || (t.startsWith("RIFF") && t.slice(8, 12) === "WEBP");
}
/** Permiso para subir un solo archivo directo al almacenamiento. Comprobar el rol antes. */
export async function permisoSubida(cubo: Cubo, carpeta: string, extension: string) {
  const ruta = `${carpeta}/${randomUUID()}.${extension}`;
  const { data, error } = await clienteSecreto().storage.from(cubo).createSignedUploadUrl(ruta);
  return error ? null : { url: data.signedUrl, ruta };
}
/** Comprueba que el archivo llegó y es una imagen de verdad. Si no lo es, lo borra. */
export async function comprobarArchivo(cubo: Cubo, ruta: string, conPdf = false): Promise<"ok" | "falta" | "invalido"> {
  const archivos = clienteSecreto().storage.from(cubo);
  const firmado = await archivos.createSignedUrl(ruta, 60);
  if (firmado.error) return "falta";
  const inicio = await fetch(firmado.data.signedUrl, { headers: { range: "bytes=0-15" }, cache: "no-store" });
  if (inicio.ok && esArchivoValido(new Uint8Array(await inicio.arrayBuffer()), conPdf)) return "ok";
  await archivos.remove([ruta]);
  return "invalido";
}
export const RUTA_IMAGEN = (carpeta: string) => new RegExp(`^${carpeta}/[0-9a-f-]{36}\\.(jpg|png|webp)$`);
export const enlaceTemporal = async (cubo: "entregas" | "comprobantes", ruta: string | null | undefined) =>
  ruta ? ((await clienteSecreto().storage.from(cubo).createSignedUrl(ruta, 300)).data?.signedUrl ?? null) : null;
