"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirUsuario } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { conUbicacion, esquemaDireccionGuardada, estadoInvalido, valoresDe, type EstadoForm } from "@/lib/validacion";

export async function guardarDireccion(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const usuario = await exigirUsuario("/cuenta/direcciones");
  const r = esquemaDireccionGuardada.safeParse(conUbicacion(Object.fromEntries(form)));
  if (!r.success) return estadoInvalido(r.error, form);
  const d = r.data;
  const id = form.get("id");
  const db = await clienteSesion();
  const municipio = await db.from("municipalities").select("province_code").eq("code", d.municipio).maybeSingle();
  if (!municipio.data) return { mensaje: "Elige el municipio otra vez.", valores: valoresDe(form) };
  const fila = {
    label: d.etiqueta, province_code: municipio.data.province_code, municipality_code: d.municipio, sector: d.sector, street: d.calle,
    house_number: d.numero, reference: d.referencia, phone: d.telefono, latitude: d.latitud ?? null, longitude: d.longitud ?? null,
    recipient_document: d.documento ?? null, postal_code: d.codigoPostal ?? null,
    ...(d.principal && { is_default: true }),
  };
  const { data, error } = z.uuid().safeParse(id).success
    ? await db.from("addresses").update(fila).eq("id", String(id)).eq("user_id", usuario.id).select("id")
    : await db.from("addresses").insert({ ...fila, user_id: usuario.id }).select("id");
  if (error || !data.length) return { mensaje: "No pudimos guardar la dirección. Prueba otra vez.", valores: valoresDe(form) };
  redirect("/cuenta/direcciones");
}

export async function borrarDireccion(form: FormData): Promise<void> {
  const usuario = await exigirUsuario("/cuenta/direcciones");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const db = await clienteSesion();
  const { data } = await db.from("addresses").delete().eq("id", id.data).eq("user_id", usuario.id).select("is_default");
  if (data?.[0]?.is_default) {
    const otra = await db.from("addresses").select("id").eq("user_id", usuario.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (otra.data) await db.from("addresses").update({ is_default: true }).eq("id", otra.data.id);
  }
  refresh();
}
