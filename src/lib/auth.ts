import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { clienteSesion } from "@/lib/supabase/server";
import type { Enums } from "@/lib/supabase/types";

export type Rol = Enums<"staff_role">;

/** Usuario actual verificado con Supabase, o null si es visitante. */
export const usuarioActual = cache(async () => {
  const supabase = await clienteSesion();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  const id = data.user.id;
  const [perfil, equipo, negocio] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", id).maybeSingle(),
    supabase.from("staff_members").select("role").eq("user_id", id).eq("is_active", true).maybeSingle(),
    supabase
      .from("businesses")
      .select("name, tax_id, phone, address, business_type, status, review_note")
      .eq("user_id", id)
      .maybeSingle(),
  ]);
  const error = perfil.error ?? equipo.error ?? negocio.error;
  if (error) throw new Error("No se pudo leer la cuenta", { cause: error });

  return {
    id,
    correo: data.user.email ?? "",
    nombre: perfil.data?.full_name ?? "",
    telefono: perfil.data?.phone ?? "",
    rol: equipo.data?.role ?? null,
    negocio: negocio.data,
  };
});

export type Usuario = NonNullable<Awaited<ReturnType<typeof usuarioActual>>>;

export async function exigirUsuario(volver = "/cuenta"): Promise<Usuario> {
  return (await usuarioActual()) ?? redirect(`/entrar?volver=${encodeURIComponent(volver)}`);
}

/** Llamar en cada página y cada acción interna, no solo en el layout. */
export async function exigirRol(...roles: Rol[]): Promise<Usuario & { rol: Rol }> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/entrar");
  // 404 y no 403: no revelamos que la ruta existe.
  if (!usuario.rol || !roles.includes(usuario.rol)) notFound();
  return { ...usuario, rol: usuario.rol };
}
