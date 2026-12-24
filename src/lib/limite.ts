import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { env } from "@/lib/env";
import { clienteSecreto } from "@/lib/supabase/server";

const REGLAS = {
  entrar_correo: { max: 8, ventana: 15 * 60 },
  entrar_ip: { max: 40, ventana: 15 * 60 },
  registro_ip: { max: 10, ventana: 60 * 60 },
  recuperar_correo: { max: 3, ventana: 60 * 60 },
  recuperar_ip: { max: 15, ventana: 60 * 60 },
  cotizar_ip: { max: 300, ventana: 15 * 60 },
  cupon_ip: { max: 60, ventana: 15 * 60 },
  pedido_ip: { max: 30, ventana: 60 * 60 },
  pedido_telefono: { max: 8, ventana: 60 * 60 },
  comprobante_pedido: { max: 10, ventana: 60 * 60 },
  rastreo_ip: { max: 60, ventana: 15 * 60 },
  rastreo_fallo: { max: 10, ventana: 24 * 60 * 60 },
} as const;

export async function ipCliente() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
}

const huella = (clave: string) => createHmac("sha256", env().RATE_LIMIT_SALT).update(clave.toLowerCase()).digest("hex");

/** true = permitido. Guarda un hash, nunca el correo ni la IP. Si falla la base, bloquea. */
export async function permitir(accion: keyof typeof REGLAS, clave: string): Promise<boolean> {
  const { max, ventana } = REGLAS[accion];
  const { data, error } = await clienteSecreto().rpc("hit_rate_limit", {
    p_action: accion,
    p_key_hash: huella(clave),
    p_max: max,
    p_window_seconds: ventana,
  });
  if (error) {
    console.error("Límite de intentos no disponible", error.message);
    return false;
  }
  return data === true;
}

/** Mira si ya se llegó al límite sin contar un intento más. Si falla la base, bloquea. */
export async function bloqueado(accion: keyof typeof REGLAS, clave: string): Promise<boolean> {
  const { max, ventana } = REGLAS[accion];
  const { data, error } = await clienteSecreto().from("rate_limits").select("attempts, window_start").eq("action", accion).eq("key_hash", huella(clave)).maybeSingle();
  return Boolean(error) || Boolean(data && data.attempts >= max && Date.parse(data.window_start) > Date.now() - ventana * 1000);
}
