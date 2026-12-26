"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { mensajeDe, operar, type Resultado } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero } from "@/lib/formato";
import { comoEnvio, envioJuyendoDe, mensajeJuyendo, pedirJuyendo, sincronizar, tarifaJuyendo, tokenJuyendo, type Tarifa } from "@/lib/juyendo";
import { articulosDe, camposDocumento, cuerpoPaquete, esquemaPaquete, esquemaRecogida, esquemaTiendaJuyendo, type EnvioJuyendo } from "@/lib/juyendo-datos";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

const FALLO = "No se pudo completar. Prueba otra vez.";
async function pedidoDe(id: string) {
  const { data } = await clienteSecreto().from("orders")
    .select("id, number, contact_name, contact_phone, street, house_number, sector, reference, warehouse_id, discount_cents, provinces(name), municipalities(name), order_recipients(postal_code), order_items(id, product_name, variant_name, quantity, line_total_cents)")
    .eq("id", id).maybeSingle();
  return data;
}
const leerPaquete = (f: FormData) => esquemaPaquete.safeParse(Object.fromEntries(f));

export type Costo = Resultado & { costo?: Tarifa };
export async function cotizarJuyendo(f: FormData): Promise<Costo> {
  await exigirRol("admin");
  const r = leerPaquete(f);
  if (!r.success) return { mensaje: r.error.issues[0].message, campo: String(r.error.issues[0].path[0]) };
  const o = await pedidoDe(r.data.pedido);
  if (!o) return { mensaje: "Ese pedido ya no existe." };
  const x = await tarifaJuyendo(r.data, articulosDe(o.order_items, o.discount_cents));
  return "mensaje" in x ? x : { ok: true, costo: x.costo };
}

export async function crearEnvioJuyendo(f: FormData): Promise<Resultado> {
  await exigirRol("admin");
  const r = leerPaquete(f);
  if (!r.success) return { mensaje: r.error.issues[0].message, campo: String(r.error.issues[0].path[0]) };
  const p = r.data, o = await pedidoDe(p.pedido);
  if (!o) return { mensaje: "Ese pedido ya no existe." };
  const db = await clienteSesion();
  const recogida = await db.from("juyendo_pickups").select("*").eq("warehouse_id", o.warehouse_id).maybeSingle();
  if (recogida.error) return { mensaje: FALLO };
  if (!recogida.data) return { mensaje: "Falta el punto de recogida de este almacén. Ponlo en Configuración, Juyendo." };
  const g = recogida.data;
  // La base comprueba el pedido y entrega la clave que impide crear o cobrar dos veces.
  const intento = await db.rpc("juyendo_begin", { p_order: o.id });
  if (intento.error) return { mensaje: mensajeDe(intento.error) };

  const cuerpo = (lugar: object) => ({
    modalidad: "regular", referencia_externa: o.number,
    remitente: { nombre: g.sender_name, telefono: g.sender_phone, ...camposDocumento(g.sender_document) },
    punto_recogida: { direccion: g.address, indicaciones: g.instructions || undefined, lat: g.latitude, lng: g.longitude },
    destinatario: {
      nombre: o.contact_name, telefono: o.contact_phone, ...camposDocumento(p.documento), direccion: `${o.street} ${o.house_number}, ${o.sector}`.slice(0, 255),
      ...lugar,
      ciudad: o.municipalities?.name, indicaciones: o.reference.slice(0, 255), lat: p.ubicacion.lat, lng: p.ubicacion.lng,
    },
    paquete: cuerpoPaquete(p, articulosDe(o.order_items, o.discount_cents)),
  });
  // El lugar es opcional: si su catálogo lo llama distinto, bastan las coordenadas. Primero se suelta solo lo que rechaza.
  const lugar = { provincia: o.provinces?.name, municipio: o.municipalities?.name }, detalle = { sector: o.sector, codigo_postal: o.order_recipients?.postal_code ?? undefined };
  let x = await pedirJuyendo("POST", "/shipments", cuerpo({ ...lugar, ...detalle }), intento.data);
  for (const siguiente of [lugar, {}]) {
    const mal = x.error?.http === 422 ? Object.keys(x.error.campos) : [];
    if (!mal.length || !mal.every((c) => /^destinatario\.(provincia|municipio|sector|codigo_postal)$/.test(c))) break;
    x = await pedirJuyendo("POST", "/shipments", cuerpo(siguiente), intento.data);
  }
  if (x.error) {
    if (!x.error.dudoso) {
      await clienteSecreto().rpc("juyendo_discard", { p_id: intento.data });
      return { mensaje: mensajeJuyendo(x.error) };
    }
    refresh();
    return { mensaje: "No sabemos si Juyendo llegó a crear el envío. Pulsa «Comprobar»; no se cobra dos veces." };
  }
  return guardar(x.datos, intento.data, (e) => (e.confirmacion === "confirmado" ? `Envío creado: ${e.codigo_orden}. Imprime la etiqueta y pégala al paquete.` : "Juyendo recibió el envío y lo confirmará en unos minutos."));
}

async function guardar(datos: unknown, id: string, listo: (e: EnvioJuyendo) => string): Promise<Resultado> {
  const e = comoEnvio(datos);
  try {
    if (!e.success) throw new Error("Respuesta de Juyendo no reconocida");
    await sincronizar(e.data, { id });
  } catch (error) {
    console.error("Juyendo guardar", error instanceof Error ? error.message : "error");
    refresh();
    return { mensaje: "Juyendo respondió, pero no pudimos guardar el resultado. Pulsa «Comprobar»." };
  }
  refresh();
  return { ok: true, mensaje: listo(e.data) };
}

/** Consulta a Juyendo. También resuelve un intento que se quedó sin respuesta. */
export async function actualizarJuyendo(f: FormData): Promise<Resultado> {
  await exigirRol("admin", "almacen");
  const id = esquemaId.safeParse(f.get("pedido"));
  const j = id.success ? await envioJuyendoDe(id.data) : null;
  if (!j) return { mensaje: "Este pedido no tiene envío en Juyendo." };
  if (j.code) {
    const x = await pedirJuyendo("GET", `/shipments/${j.code}`);
    return x.error ? { mensaje: mensajeJuyendo(x.error) } : guardar(x.datos, j.id, (e) => `Estado al día: ${e.estado?.nombre ?? "sin novedad"}.`);
  }
  const o = await pedidoDe(id.data!);
  const x = await pedirJuyendo("GET", `/shipments?por_pagina=100&referencia_externa=${encodeURIComponent(o!.number)}`);
  if (x.error) return { mensaje: mensajeJuyendo(x.error) };
  const lista = (Array.isArray(x.datos) ? x.datos : []).flatMap((d) => { const e = comoEnvio(d); return e.success && e.data.referencia_externa === o!.number ? [e.data] : []; });
  const { data: otros, error } = await clienteSecreto().from("juyendo_shipments").select("external_id").eq("order_id", o!.id).neq("id", j.id);
  if (error) return { mensaje: FALLO };
  const e = j.external_id ? lista.find((d) => d.id === j.external_id) : lista.find((d) => !otros.some((t) => t.external_id === d.id));
  if (e) return guardar(e, j.id, (d) => (d.confirmacion === "confirmado" ? `Envío confirmado: ${d.codigo_orden}.` : d.confirmacion === "rechazado" ? "Juyendo rechazó el envío. Corrige los datos y créalo otra vez." : "Juyendo todavía no lo confirma."));
  if (j.state !== "creando") return { mensaje: "Juyendo todavía no lo confirma." };
  // Una petición lenta podría seguir en curso: soltarla antes de tiempo permitiría cobrar dos veces.
  if (Date.now() - Date.parse(j.created_at) < 180_000) return { mensaje: "Juyendo aún no lo muestra. Espera 3 minutos y vuelve a comprobar." };
  await clienteSecreto().rpc("juyendo_discard", { p_id: j.id });
  refresh();
  return { ok: true, mensaje: "Juyendo no lo había creado. Puedes intentarlo otra vez." };
}

const vivo = async (f: FormData) => {
  const id = esquemaId.safeParse(f.get("pedido"));
  const j = id.success ? await envioJuyendoDe(id.data) : null;
  return j?.code && j.state === "confirmado" ? { id: j.id, code: j.code } : null;
};
export async function costoCancelar(f: FormData): Promise<Resultado> {
  await exigirRol("admin");
  const j = await vivo(f);
  if (!j) return { mensaje: "No hay un envío confirmado para cancelar." };
  const x = await pedirJuyendo("GET", `/shipments/${j.code}/cancellation`);
  if (x.error) return { mensaje: mensajeJuyendo(x.error) };
  const c = z.looseObject({ se_puede: z.boolean(), motivo: z.string().nullish(), cargo: z.number().nullish() }).safeParse(x.datos);
  if (!c.success) return { mensaje: "Juyendo respondió algo que no esperábamos." };
  if (!c.data.se_puede) return { mensaje: c.data.motivo || "Ese envío ya no se puede cancelar." };
  return { ok: true, mensaje: c.data.cargo ? `Cancelar ahora cuesta ${dinero(Math.round(c.data.cargo * 100))}. El resto vuelve a tu saldo.` : "Cancelar ahora es gratis. Todo vuelve a tu saldo." };
}
export async function cancelarJuyendo(f: FormData): Promise<Resultado> {
  await exigirRol("admin");
  const motivo = z.string().trim().min(3).max(255).safeParse(f.get("motivo"));
  if (!motivo.success) return { mensaje: "Escribe el motivo, con 3 letras o más.", campo: "motivo" };
  const j = await vivo(f);
  if (!j) return { mensaje: "No hay un envío confirmado para cancelar." };
  const x = await pedirJuyendo("POST", `/shipments/${j.code}/cancel`, { motivo: motivo.data });
  return x.error ? { mensaje: mensajeJuyendo(x.error) } : guardar(x.datos, j.id, () => "Envío cancelado en Juyendo. El pedido sigue abierto.");
}

export const guardarRecogida = async (f: FormData) =>
  operar(["admin"], esquemaRecogida, f, (d, db) => db.from("juyendo_pickups").upsert({
    warehouse_id: d.almacen, sender_name: d.nombre, sender_phone: d.telefono, sender_document: d.documento, address: d.direccion, instructions: d.indicaciones, latitude: d.ubicacion.lat, longitude: d.ubicacion.lng,
  }), "Punto de recogida guardado.");

/** Desde aquí la tienda cobra el envío con la tarifa de Juyendo, o vuelve a las zonas. */
export const guardarTienda = async (f: FormData) =>
  operar(["admin"], esquemaTiendaJuyendo, f, async (d, db) => {
    if (d.activo && !tokenJuyendo()) return { mensaje: "Primero conecta Juyendo." };
    const { data, error } = await db.from("store_settings").update({ value: { ...d, gratisDesde: d.gratisDesde ?? null } }).eq("key", "juyendo_tienda").select("key");
    return error ? { error } : data.length ? undefined : { mensaje: FALLO };
  }, "Guardado.", ["zonas"]);
