import "server-only";
import { refresh, updateTag } from "next/cache";
import type { z } from "zod";
import { exigirRol, type Rol, type Usuario } from "@/lib/auth";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

export type Resultado = { ok?: boolean; mensaje?: string; campo?: string };
type ErrorDb = { message: string; code?: string; details?: string | null };
type Db = Awaited<ReturnType<typeof clienteSesion>>;

const MENSAJES: Record<string, string> = {
  falta_pago: "Primero aprueba la transferencia en Pagos por revisar.",
  falta_motivo: "Escribe el motivo, con 3 letras o más.",
  revisa_pago: "Hay un comprobante en revisión. Apruébalo o recházalo primero.",
  usa_entrega: "Usa el formulario de entrega para este cambio.",
  estado_repetido: "El pedido ya estaba en ese estado.",
  pago_no_encontrado: "Ese pago ya no existe. Vuelve a cargar la página.",
  pago_ya_revisado: "Este pago ya fue revisado o el pedido cambió.",
  no_se_puede_reembolsar: "Solo se marca un pago aprobado de un pedido cancelado o devuelto.",
  pedido_cerrado: "El pedido ya no admite ese cambio.",
  repartidor_no_valido: "Elige un repartidor activo.",
  almacen_no_valido: "Elige un almacén activo y distinto.",
  almacen_incompleto: "Ese almacén no tiene todo el pedido.",
  traslado_en_camino: "Hay un traslado en camino para este pedido. Recíbelo primero.",
  traslado_cerrado: "Ese traslado ya se cerró.",
  traslado_de_pedido: "Este traslado es de un pedido. Cambia el almacén del pedido o cancélalo.",
  otro_almacen: "Solo puedes mover la existencia de tu almacén.",
  falta_quien_recibe: "Escribe quién recibió el pedido.",
  falta_foto: "Falta la foto de la entrega.",
  combo_sin_existencia: "La existencia de un combo sale de sus piezas.",
  cantidad_no_valida: "Revisa la cantidad.",
  existencia_insuficiente: "No alcanza lo disponible: parte está apartada para pedidos.",
  pedido_no_entregado: "Solo se devuelven artículos de un pedido entregado.",
  devolucion_cerrada: "Esa devolución ya se revisó.",
  articulo_borrado: "Ese producto ya no existe; regístralo como entrada.",
  pieza_no_encontrada: "No hay ningún producto simple con ese SKU.",
  juyendo_ya_enviado: "Este pedido ya tiene un envío en Juyendo.",
  juyendo_estado: "Confirma el pedido antes de enviarlo con Juyendo.",
  juyendo_traslado: "Falta recibir el traslado antes de enviarlo.",
  juyendo_no_cobra: "Juyendo no cobra al entregar. Usa tu repartidor para los pedidos de pago al recibir.",
  juyendo_falta_aceptar: "Un administrador tiene que verificar y aceptar el envío con Juyendo antes de despacharlo.",
  juyendo_cancela_primero: "Este pedido tiene un envío en Juyendo. Cancélalo primero en «Envío con Juyendo».",
  variante_ajena: "Una variante es de otro producto. Vuelve a cargar la página.",
};
export function mensajeDe(e: ErrorDb): string {
  const t = `${e.message} ${e.details ?? ""}`;
  if (e.message === "pieza_no_encontrada") return `${MENSAJES.pieza_no_encontrada} SKU: ${e.details}`;
  if (MENSAJES[e.message]) return MENSAJES[e.message];
  if (/completar el traslado/.test(t)) return "Falta recibir el traslado antes de despachar.";
  if (/Cambio de estado no valido/.test(t)) return "El pedido cambió. Vuelve a cargar la página.";
  if (/areas_unica/.test(t)) return "Uno de esos municipios o sectores ya está en otra zona.";
  if (/al menos un administrador/.test(t)) return "Debe quedar al menos un administrador activo.";
  if (/tracking_url/.test(t)) return "El enlace de rastreo debe empezar con https://";
  if (e.code === "23505") return /sku/.test(t) ? "Ese SKU ya lo usa otro producto." : /barcode/.test(t) ? "Ese código de barras ya existe." : "Ya existe otro con ese nombre o código.";
  if (e.code === "23P01") return "Ya hay otro precio para ese período o cantidad.";
  if (e.code === "23503") return "No se puede borrar: está en uso. Desactívalo.";
  if (e.code === "42501") return "No tienes permiso para hacer esto.";
  console.error("Panel", e.code, e.message);
  return "No se pudo guardar. Prueba otra vez.";
}

/** Toda acción del panel pasa por aquí: comprueba el rol, valida y traduce el error de la base. */
export async function operar<S extends z.ZodType>(
  roles: Rol[], esquema: S, entrada: unknown,
  hacer: (d: z.infer<S>, db: Db, u: Usuario & { rol: Rol }) => PromiseLike<{ error: ErrorDb | null } | { mensaje: string } | void>,
  listo = "Guardado.", tags: string[] = [],
): Promise<Resultado> {
  const u = await exigirRol(...roles);
  const r = esquema.safeParse(entrada instanceof FormData ? Object.fromEntries(entrada) : entrada);
  if (!r.success) return { mensaje: r.error.issues[0].message, campo: r.error.issues[0].path.join(".") };
  const hecho = await hacer(r.data, await clienteSesion(), u);
  if (hecho && "mensaje" in hecho) return { mensaje: hecho.mensaje };
  if (hecho?.error) return { mensaje: mensajeDe(hecho.error) };
  tags.forEach((t) => updateTag(t));
  refresh();
  return { ok: true, mensaje: listo };
}

export function leer<T>({ data, error }: { data: T; error: ErrorDb | null }): NonNullable<T> {
  if (error || data == null) throw new Error("No se pudieron leer los datos", { cause: error });
  return data;
}
/** Nombres de personas por id. Llamar solo después de comprobar el rol. */
export async function nombres(ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((x) => x !== null))];
  if (!unicos.length) return new Map();
  const filas = leer(await clienteSecreto().from("profiles").select("id, full_name").in("id", unicos));
  return new Map(filas.map((p) => [p.id, p.full_name || "Sin nombre"]));
}
export async function equipoDe(...roles: Rol[]) {
  const filas = leer(await clienteSecreto().from("staff_members").select("user_id").eq("is_active", true).in("role", roles));
  return [...(await nombres(filas.map((f) => f.user_id)))].map(([id, nombre]) => ({ id, nombre }));
}
export const almacenes = async () =>
  leer(await clienteSecreto().from("warehouses").select("id, name, is_primary, provinces(name)").eq("is_active", true).order("is_primary", { ascending: false }).order("name"));

export const PAGINA = 30;
/** Número de página de la dirección, desde 1. */
export const pagina = (v: unknown) => Math.min(Math.max(Math.trunc(Number(v)) || 1, 1), 1000);
export const uno = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
/** Texto que entra en un filtro .or() de la API: solo letras, números, espacio y guion. */
export const buscable = (v: string) => v.replace(/[^\p{L}\p{N} -]/gu, "").trim();
