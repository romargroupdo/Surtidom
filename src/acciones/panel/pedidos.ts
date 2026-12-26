"use server";

import { z } from "zod";
import { operar } from "@/lib/admin";
import { clienteSecreto } from "@/lib/supabase/server";
import { esquemaId, pesos, vacio } from "@/lib/validacion-panel";

const nota = z.string().trim().max(300).default("");
const OPERA = ["admin", "almacen"] as const;

export const cambiarEstado = async (f: FormData) =>
  operar([...OPERA], z.object({ pedido: esquemaId, estado: z.enum(["confirmado", "preparando", "despachado", "en_camino", "cancelado", "devuelto"]), nota }), f,
    (d, db) => db.rpc("set_order_status", { p_order: d.pedido, p_status: d.estado, p_note: d.nota || undefined }), "Estado actualizado.", ["productos"]);

export const entregarDesdePanel = async (f: FormData) =>
  operar([...OPERA], z.object({ pedido: esquemaId, recibe: z.string().trim().max(120) }), f,
    (d, db) => db.rpc("deliver_order", { p_order: d.pedido, p_received_by: d.recibe }), "Pedido entregado.");

export const fallarDesdePanel = async (f: FormData) =>
  operar([...OPERA], z.object({ pedido: esquemaId, motivo: nota, rechazo: z.string().optional() }), f,
    (d, db) => db.rpc("fail_delivery", { p_order: d.pedido, p_reason: d.motivo, p_rejected: d.rechazo === "on" }), "Intento registrado.");

export const asignarRepartidor = async (f: FormData) =>
  operar([...OPERA], z.object({ pedido: esquemaId, repartidor: vacio(esquemaId) }), f,
    // Vacío quita la asignación; el tipo generado no refleja que acepta null.
    (d, db) => db.rpc("assign_courier", { p_order: d.pedido, p_courier: (d.repartidor ?? null) as string }), "Repartidor actualizado.");

export const cambiarAlmacen = async (f: FormData) =>
  operar([...OPERA], z.object({ pedido: esquemaId, almacen: esquemaId }), f, (d, db) => db.rpc("change_warehouse", { p_order: d.pedido, p_warehouse: d.almacen }), "Almacén actualizado.");

const guia = z.object({
  pedido: esquemaId, empresa: z.string().trim().max(80), numero: z.string().trim().max(80),
  enlace: vacio(z.string().trim().max(400).regex(/^https:\/\//, "El enlace de rastreo debe empezar con https://")), costo: vacio(pesos()),
});
export const guardarEnvio = async (f: FormData) =>
  operar([...OPERA], guia, f, (d, db) => db.rpc("save_shipment", { p_order: d.pedido, p_carrier: d.empresa, p_number: d.numero, p_url: d.enlace ?? "", p_cost_cents: d.costo }), "Envío guardado.");

export const revisarPago = async (f: FormData) =>
  operar(["admin"], z.object({ pago: esquemaId, decision: z.enum(["aprobar", "rechazar"]), nota }), f,
    (d, db) => db.rpc("review_payment", { p_payment: d.pago, p_approve: d.decision === "aprobar", p_note: d.nota || undefined }), "Pago revisado.");

export const marcarReembolso = async (f: FormData) =>
  operar(["admin"], z.object({ pago: esquemaId }), f, (d, db) => db.rpc("mark_refunded", { p_payment: d.pago }), "Reembolso registrado.");

export const guardarComision = async (f: FormData) =>
  operar(["admin"], z.object({ pago: esquemaId, comision: vacio(pesos()) }), f, (d, db) => db.rpc("save_payment_fee", { p_payment: d.pago, p_fee_cents: d.comision }), "Comisión guardada.");

export const permitirAlRecibir = async (f: FormData) =>
  operar(["admin"], z.object({ usuario: vacio(esquemaId), telefono: vacio(z.string().regex(/^\d{10}$/)), bloquear: z.enum(["si", "no"]) }), f,
    (d, db) => db.rpc("set_cod_blocked", { p_blocked: d.bloquear === "si", p_user: d.usuario, p_phone: d.telefono }), "Cambio guardado.");

/** Solo deja constancia de que se abrió el mensaje; WhatsApp no nos dice si se envió. */
export const registrarAviso = async (pedido: string, plantilla: string) =>
  operar([...OPERA], z.object({ pedido: esquemaId, plantilla: z.enum(["confirmar", "despacho", "entrega", "datos"]) }), { pedido, plantilla },
    (d) => clienteSecreto().from("notifications").insert({ order_id: d.pedido, channel: "whatsapp_enlace", template: d.plantilla }), "");

export const crearDevolucion = async (f: FormData) =>
  operar([...OPERA], z.object({ articulo: esquemaId, cantidad: z.coerce.number().int(), motivo: nota }), f,
    (d, db) => db.rpc("create_return", { p_item: d.articulo, p_quantity: d.cantidad, p_reason: d.motivo }), "Devolución registrada.");

export const revisarDevolucion = async (f: FormData) =>
  operar([...OPERA], z.object({ devolucion: esquemaId, estado: z.enum(["recibida", "rechazada", "apta", "no_apta"]), almacen: vacio(esquemaId) }), f,
    (d, db) => db.rpc("review_return", { p_return: d.devolucion, p_status: d.estado, p_warehouse: d.almacen }), "Devolución actualizada.", ["productos"]);
