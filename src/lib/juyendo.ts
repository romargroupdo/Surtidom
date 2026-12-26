import "server-only";
import { z } from "zod";
import { esquemaEnvio, motivoDe, soloNecesario, type EnvioJuyendo } from "@/lib/juyendo-datos";
import { clienteSecreto } from "@/lib/supabase/server";

/** Sin token, la integración queda apagada y el panel sigue funcionando con la guía a mano. */
export const tokenJuyendo = () => (/^jy_(test|live)_\S+$/.test(process.env.JUYENDO_TOKEN ?? "") ? process.env.JUYENDO_TOKEN! : null);
export const secretoJuyendo = () => process.env.JUYENDO_WEBHOOK_SECRET || null;
export const enPruebas = () => tokenJuyendo()?.startsWith("jy_test_") ?? false;
const API = "https://business.juyendo.do/api/v1";
/** Las pruebas automáticas usan un servidor propio. Fuera de esta computadora siempre es Juyendo: el token no viaja a otro sitio. */
const base = () => (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.JUYENDO_URL_PRUEBAS ?? "") && !process.env.VERCEL ? process.env.JUYENDO_URL_PRUEBAS! : API);

export type ErrorJuyendo = { http: number; codigo: string; mensaje: string; campos: Record<string, string[]>; /** No se sabe si Juyendo llegó a hacerlo: hay que repetir con la misma clave. */ dudoso: boolean };
type Respuesta = { datos: unknown; error?: undefined } | { datos?: undefined; error: ErrorJuyendo };

const llamar = (ruta: string, init: RequestInit = {}) =>
  fetch(`${base()}${ruta}`, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25_000), headers: { Authorization: `Bearer ${tokenJuyendo()}`, Accept: "application/json", ...init.headers } });

export async function pedirJuyendo(metodo: "GET" | "POST", ruta: string, cuerpo?: unknown, clave?: string): Promise<Respuesta> {
  if (!tokenJuyendo()) return { error: { http: 0, codigo: "sin_token", mensaje: "Juyendo no está conectado.", campos: {}, dudoso: false } };
  let http = 0;
  try {
    const r = await llamar(ruta, { method: metodo, headers: { ...(cuerpo !== undefined && { "Content-Type": "application/json" }), ...(clave && { "Idempotency-Key": clave }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    http = r.status;
    const j = (await r.json()) as { datos?: unknown; error?: { codigo?: string; mensaje?: string; errores?: Record<string, string[]> } };
    if (r.ok && j.datos !== undefined) return { datos: j.datos };
    const codigo = j.error?.codigo ?? "desconocido";
    return { error: { http, codigo, mensaje: j.error?.mensaje ?? "", campos: j.error?.errores ?? {}, dudoso: r.ok || http >= 500 || http === 408 || http === 409 } };
  } catch (e) {
    console.error("Juyendo", metodo, ruta.split("?")[0], http, e instanceof Error ? e.name : "error");
    return { error: { http, codigo: "sin_respuesta", mensaje: "", campos: {}, dudoso: true } };
  }
}

const MENSAJES: Record<string, string> = {
  saldo_insuficiente: "No te alcanza el saldo en Juyendo. Recárgalo y vuelve a intentarlo.",
  token_invalido: "Juyendo no reconoce el token. Crea uno nuevo y cámbialo en Vercel.",
  token_vencido: "El token de Juyendo venció. Crea uno nuevo y cámbialo en Vercel.",
  token_requerido: "Falta el token de Juyendo.",
  api_deshabilitada: "El acceso por API está apagado en tu cuenta de Juyendo.",
  ip_no_permitida: "El token de Juyendo está limitado a otras direcciones. Créalo sin restricción de IP.",
  empresa_inactiva: "Tu empresa está inactiva en Juyendo.",
  limite_excedido: "Demasiadas consultas seguidas. Espera un minuto.",
  no_encontrado: "Juyendo no encuentra ese envío.",
  no_cancelable: "Ese envío ya terminó y no se puede cancelar.",
  cancelacion_no_disponible: "Juyendo todavía no permite cancelarlo desde aquí. Escríbeles para cancelarlo.",
  etiqueta_no_disponible: "La etiqueta aún no está lista. Prueba en unos minutos.",
  sin_respuesta: "Juyendo no respondió. Prueba otra vez.",
  sin_token: "Juyendo no está conectado.",
};
export function mensajeJuyendo(e: ErrorJuyendo): string {
  const campo = Object.values(e.campos).flat()[0];
  if (campo) return `Juyendo pide corregir: ${String(campo).slice(0, 200)}`;
  return MENSAJES[e.codigo] ?? (e.mensaje ? `Juyendo respondió: ${e.mensaje.slice(0, 200)}` : "Juyendo no pudo completar la solicitud. Prueba otra vez.");
}

/** Guarda lo que dice Juyendo y mueve el pedido. Devuelve false si el envío no es de esta tienda; lanza si la base falla. */
export async function sincronizar(e: EnvioJuyendo, o: { id?: string; evento?: string; motivo?: string } = {}): Promise<boolean> {
  const { data, error } = await clienteSecreto().rpc("juyendo_sync", { p_envio: soloNecesario(e), p_id: o.id, p_event: o.evento, p_reason: o.motivo ?? motivoDe(e) });
  if (error) throw new Error(`No se pudo guardar el envío de Juyendo: ${error.message}`);
  return data;
}
export const comoEnvio = (v: unknown) => esquemaEnvio.safeParse(v);

export async function etiquetaJuyendo(codigo: string): Promise<{ pdf: ArrayBuffer } | { mensaje: string }> {
  if (!tokenJuyendo()) return { mensaje: MENSAJES.sin_token };
  try {
    const r = await llamar(`/shipments/${codigo}/label`, { headers: { Accept: "application/pdf" } });
    if (r.ok && r.headers.get("content-type")?.startsWith("application/pdf")) return { pdf: await r.arrayBuffer() };
    return { mensaje: r.status === 409 ? MENSAJES.etiqueta_no_disponible : r.status === 404 ? MENSAJES.no_encontrado : "No se pudo descargar la etiqueta. Prueba otra vez." };
  } catch {
    return { mensaje: MENSAJES.sin_respuesta };
  }
}

const esquemaCuenta = z.looseObject({ disponible: z.number(), permite_envios: z.boolean().nullish(), saldo_bajo: z.boolean().nullish() });
export async function saldoJuyendo(): Promise<{ disponible: number; permite: boolean; bajo: boolean } | { mensaje: string }> {
  const r = await pedirJuyendo("GET", "/balance");
  if (r.error) return { mensaje: mensajeJuyendo(r.error) };
  const s = esquemaCuenta.safeParse(r.datos);
  return s.success ? { disponible: Math.round(s.data.disponible * 100), permite: s.data.permite_envios !== false, bajo: s.data.saldo_bajo === true } : { mensaje: "Juyendo respondió algo que no esperábamos." };
}

/** Último intento de envío de un pedido. Llamar solo después de comprobar el rol. */
export async function envioJuyendoDe(pedido: string) {
  const { data, error } = await clienteSecreto().from("juyendo_shipments").select("id, external_id, code, is_test, state, status, status_name, status_at, reason, created_at").eq("order_id", pedido).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("No se pudo leer el envío de Juyendo", { cause: error });
  return data;
}
export type EnvioDelPedido = NonNullable<Awaited<ReturnType<typeof envioJuyendoDe>>>;
