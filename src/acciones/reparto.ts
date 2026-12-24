"use server";

import { z } from "zod";
import { mensajeDe, operar, type Resultado } from "@/lib/admin";
import { comprobarArchivo, permisoSubida, RUTA_IMAGEN } from "@/lib/archivos";
import { exigirRol } from "@/lib/auth";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

const ROLES = ["repartidor", "admin"] as const;
export const salirAEntregar = async (f: FormData) =>
  operar([...ROLES], z.object({ pedido: esquemaId }), f, (d, db) => db.rpc("set_order_status", { p_order: d.pedido, p_status: "en_camino" }), "En camino.");
export const noEntregado = async (f: FormData) =>
  operar([...ROLES], z.object({ pedido: esquemaId, motivo: z.enum(["No había nadie", "No contestó el teléfono", "Dirección incorrecta", "Pidió otra fecha", "No tenía el dinero", "No quiso recibirlo"], "Elige el motivo"), detalle: z.string().trim().max(200) }), f,
    (d, db) => db.rpc("fail_delivery", { p_order: d.pedido, p_reason: d.detalle ? `${d.motivo}. ${d.detalle}` : d.motivo, p_rejected: d.motivo === "No quiso recibirlo" }), "Intento registrado.");

/** RLS solo le deja leer los pedidos que tiene asignados. */
async function asignado(pedido: string) {
  const u = await exigirRol(...ROLES);
  if (!esquemaId.safeParse(pedido).success) return false;
  const { data } = await (await clienteSesion()).from("orders").select("id").eq("id", pedido).eq("courier_id", u.id).eq("status", "en_camino").maybeSingle();
  return Boolean(data);
}
export async function prepararFotoEntrega(pedido: string) {
  if (!(await asignado(pedido))) return { mensaje: "Esta entrega ya no está en camino. Vuelve a cargar la página." };
  return (await permisoSubida("entregas", pedido, "jpg")) ?? { mensaje: "No se pudo preparar la foto. Prueba otra vez." };
}
export async function entregar(pedido: string, recibe: string, ruta: string): Promise<Resultado> {
  if (!(await asignado(pedido))) return { mensaje: "Esta entrega ya no está en camino. Vuelve a cargar la página." };
  return operar([...ROLES], z.object({ recibe: z.string().trim().min(2, "Escribe quién recibió el pedido").max(120), ruta: z.string().regex(RUTA_IMAGEN(pedido)) }), { recibe, ruta }, async (d, db) => {
    if ((await comprobarArchivo("entregas", d.ruta)) !== "ok") return { mensaje: "La foto no llegó bien. Tómala otra vez." };
    const { error } = await db.rpc("deliver_order", { p_order: pedido, p_received_by: d.recibe, p_photo: d.ruta });
    if (!error) return;
    await clienteSecreto().storage.from("entregas").remove([d.ruta]);
    return { mensaje: mensajeDe(error) };
  }, "Entrega registrada.");
}
