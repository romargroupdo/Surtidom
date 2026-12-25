"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { exigirUsuario } from "@/lib/auth";
import { pasarCarritoACuenta } from "@/lib/carrito";
import { ipCliente, permitir } from "@/lib/limite";
import { rutaSegura } from "@/lib/rutas";
import { clienteSesion } from "@/lib/supabase/server";
import {
  esquemaClave, esquemaEntrar, esquemaRecuperar, esquemaRegistro, esquemaRegistroEmpresa, estadoInvalido, valoresDe, type EstadoForm,
} from "@/lib/validacion";

const DEMASIADOS = "Demasiados intentos. Espera unos minutos y prueba otra vez.";

export async function entrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const r = esquemaEntrar.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const [porIp, porCorreo] = await Promise.all([permitir("entrar_ip", await ipCliente()), permitir("entrar_correo", r.data.correo)]);
  if (!porIp || !porCorreo) return { mensaje: DEMASIADOS, valores: valoresDe(form) };

  const supabase = await clienteSesion();
  const { data, error } = await supabase.auth.signInWithPassword({ email: r.data.correo, password: r.data.clave });
  if (error) {
    return {
      mensaje: error.code === "invalid_credentials" ? "El correo o la contraseña no coinciden." : "No pudimos entrar. Prueba otra vez.",
      valores: valoresDe(form),
    };
  }
  await pasarCarritoACuenta(supabase, data.user.id);
  redirect(rutaSegura(form.get("volver")));
}

export async function registrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const r = esquemaRegistro.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  return crearCuenta(r.data, null, form);
}

/** Crea la cuenta y envía la solicitud. La base solo la acepta en "pendiente": los precios al por mayor esperan la aprobación. */
export async function registrarEmpresa(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const r = esquemaRegistroEmpresa.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const d = r.data;
  return crearCuenta(d, { name: d.empresa, tax_id: d.documento, phone: d.telefono, address: d.direccion, business_type: d.tipo }, form);
}

type Negocio = { name: string; tax_id: string; phone: string; address: string; business_type: string };
async function crearCuenta(d: z.infer<typeof esquemaRegistro>, negocio: Negocio | null, form: FormData): Promise<EstadoForm> {
  if (!(await permitir("registro_ip", await ipCliente()))) return { mensaje: DEMASIADOS, valores: valoresDe(form) };

  const supabase = await clienteSesion();
  const { data, error } = await supabase.auth.signUp({
    email: d.correo,
    password: d.clave,
    options: { data: { full_name: d.nombre, phone: d.telefono } },
  });
  if (error) {
    return {
      mensaje: error.code === "weak_password"
        ? "Usa una contraseña más segura."
        : "No pudimos crear la cuenta. Si ya tienes una con ese correo, entra o recupera tu contraseña.",
      valores: valoresDe(form),
    };
  }
  if (!data.session) {
    return { ok: true, mensaje: `Te enviamos un correo para confirmar tu cuenta.${negocio ? " Después completa tu solicitud en Cuenta, Cuenta de negocio." : ""}` };
  }
  const id = data.session.user.id, volver = rutaSegura(form.get("volver"));
  if (negocio) {
    const r = await supabase.from("businesses").insert({ ...negocio, user_id: id });
    if (r.error) console.error("Solicitud de empresa", r.error.code);
    await pasarCarritoACuenta(supabase, id);
    // Esa página muestra "en revisión" o, si la solicitud no se guardó, el formulario para enviarla.
    redirect(r.error || volver === "/cuenta" ? "/cuenta/negocio" : volver);
  }
  await pasarCarritoACuenta(supabase, id);
  redirect(volver);
}

export async function recuperar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const r = esquemaRecuperar.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const [porIp, porCorreo] = await Promise.all([permitir("recuperar_ip", await ipCliente()), permitir("recuperar_correo", r.data.correo)]);
  if (!porIp || !porCorreo) return { mensaje: DEMASIADOS, valores: valoresDe(form) };

  const supabase = await clienteSesion();
  const { error } = await supabase.auth.resetPasswordForEmail(r.data.correo);
  if (error) console.error("Recuperar contraseña", error.code);
  // Misma respuesta exista o no la cuenta.
  return { ok: true, mensaje: "Si ese correo tiene una cuenta, te enviamos un enlace para cambiar la contraseña." };
}

/** El enlace del correo abre una página con botón: así un antivirus que visite el enlace no lo gasta. */
export async function confirmarEnlace(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const token = form.get("token_hash");
  if (typeof token !== "string" || !token) return { mensaje: "El enlace no es válido." };
  const supabase = await clienteSesion();
  const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error) return { mensaje: "El enlace venció o ya se usó. Solicita uno nuevo." };
  redirect("/cuenta/clave");
}

export async function cambiarClave(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirUsuario("/cuenta/clave");
  const r = esquemaClave.safeParse(Object.fromEntries(form));
  if (!r.success) return estadoInvalido(r.error, form);
  const supabase = await clienteSesion();
  const { error } = await supabase.auth.updateUser({ password: r.data.clave });
  if (error) {
    return { mensaje: error.code === "same_password" ? "Usa una contraseña distinta a la anterior." : "No pudimos cambiar la contraseña." };
  }
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true, mensaje: "Contraseña actualizada." };
}

export async function salir() {
  const supabase = await clienteSesion();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
