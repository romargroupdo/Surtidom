"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioActual } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export async function marcarFavorito(productoId: string, activo: boolean): Promise<"ok" | "entrar" | "error"> {
  const r = z.object({ id: z.uuid(), activo: z.boolean() }).safeParse({ id: productoId, activo });
  if (!r.success) return "error";
  const usuario = await usuarioActual();
  if (!usuario) return "entrar";
  const tabla = (await clienteSesion()).from("favorites");
  const { error } = r.data.activo
    ? await tabla.insert({ user_id: usuario.id, product_id: r.data.id })
    : await tabla.delete().eq("user_id", usuario.id).eq("product_id", r.data.id);
  if (error && error.code !== "23505") return "error"; // 23505: ya era favorito
  refresh();
  return "ok";
}
