"use server";

import { refresh } from "next/cache";
import { exigirUsuario, usuarioActual } from "@/lib/auth";
import { completarPerfil } from "@/lib/contacto";
import { clienteSesion } from "@/lib/supabase/server";
import { esquemaContacto, esquemaNegocio, esquemaPerfil, estadoInvalido, valoresDe, type EstadoForm } from "@/lib/validacion";

export async function guardarPerfil(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const usuario = await exigirUsuario("/cuenta/perfil");
  const r = esquemaPerfil.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const supabase = await clienteSesion();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: r.data.nombre, phone: r.data.telefono })
    .eq("id", usuario.id);
  if (error) return { mensaje: "No pudimos guardar los cambios. Prueba otra vez.", valores: valoresDe(form) };
  refresh();
  return { ok: true, mensaje: "Datos guardados.", valores: valoresDe(form) };
}

/** Al comprar: guarda el nombre y el teléfono que le faltaban a la cuenta. Si falla, la compra sigue. */
export async function guardarContacto(entrada: unknown): Promise<void> {
  const r = esquemaContacto.safeParse(entrada);
  const usuario = r.success && (await usuarioActual());
  if (usuario) await completarPerfil(usuario, r.data);
}

export async function solicitarNegocio(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const usuario = await exigirUsuario("/cuenta/negocio");
  const r = esquemaNegocio.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const d = r.data;
  const fila = { name: d.nombre, tax_id: d.documento, phone: d.telefono, address: d.direccion, business_type: d.tipo };
  const supabase = await clienteSesion();
  // La base de datos solo deja crear en "pendiente" y corregir mientras no esté aprobada.
  const { data, error } = usuario.negocio
    ? await supabase.from("businesses").update(fila).eq("user_id", usuario.id).select("id")
    : await supabase.from("businesses").insert({ ...fila, user_id: usuario.id }).select("id");
  if (error || !data.length) return { mensaje: "No pudimos enviar la solicitud. Prueba otra vez.", valores: valoresDe(form) };
  refresh();
  return { ok: true, mensaje: "Recibimos tu solicitud.", valores: valoresDe(form) };
}
