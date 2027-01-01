import "server-only";
import type { Usuario } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

type Contacto = { nombre: string; telefono: string };

/** Nombre y teléfono para comprar. Lo que falte en el perfil se toma de su último pedido, sus direcciones o su negocio. */
export async function contactoDe(u: Usuario, direcciones: { telefono: string }[]): Promise<Contacto> {
  if (u.nombre && u.telefono) return { nombre: u.nombre, telefono: u.telefono };
  const { data, error } = await (await clienteSesion())
    .from("orders").select("contact_name, contact_phone").eq("user_id", u.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) console.error("Contacto del último pedido", error.code); // sin esto también se puede comprar
  return {
    nombre: u.nombre || data?.contact_name || "",
    telefono: u.telefono || (data?.contact_phone as string | undefined) || direcciones[0]?.telefono || u.negocio?.phone || "",
  };
}

/** Guarda en el perfil solo lo que estaba vacío: cambiar los datos de un pedido no cambia los de la cuenta. */
export async function completarPerfil(u: Usuario, c: Contacto) {
  const falta = { ...(!u.nombre && { full_name: c.nombre }), ...(!u.telefono && { phone: c.telefono }) };
  if (!Object.keys(falta).length) return;
  const { error } = await (await clienteSesion()).from("profiles").update(falta).eq("id", u.id);
  if (error) console.error("Completar perfil", error.code);
}
