"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { comprobarArchivo, permisoSubida } from "@/lib/archivos";
import { usuarioActual } from "@/lib/auth";
import { agregarAlCarrito, cotizar, cotizarConEnvio, leerCarrito, vaciarCookie, type Cotizacion } from "@/lib/carrito";
import { completarPerfil } from "@/lib/contacto";
import { ajustesTienda } from "@/lib/juyendo";
import { ipCliente, permitir } from "@/lib/limite";
import { metodoListo } from "@/lib/pagos";
import { claveInvitado, hashClave, pedidoAutorizado } from "@/lib/pedidos";
import { clientePublico, clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import { esquemaCotizar, esquemaPedido, paraJuyendo, type Direccion } from "@/lib/validacion";

const DEMASIADOS = "Demasiados intentos. Espera unos minutos y prueba otra vez.";
const SIN_TARIFA = "Juyendo no pudo calcular el envío ahora. Prueba otra vez en unos minutos.";
const FALLO = "Algo falló de nuestro lado. Prueba otra vez.";

export type RespuestaCotizar = { cotizacion?: Cotizacion; mensaje?: string };

export async function cotizarPedido(entrada: unknown): Promise<RespuestaCotizar> {
  const r = esquemaCotizar.safeParse(entrada);
  if (!r.success) return { mensaje: "Revisa la dirección y el teléfono." };
  const ip = await ipCliente();
  if (!(await permitir("cotizar_ip", ip)) || (r.data.cupon && !(await permitir("cupon_ip", ip)))) return { mensaje: DEMASIADOS };
  const [usuario, items] = await Promise.all([usuarioActual(), leerCarrito()]);
  if (!items.length) return { mensaje: "Tu carrito está vacío." };
  const cotizacion = await cotizar(items, usuario?.id ?? null, r.data);
  return cotizacion.sinTarifa ? { mensaje: SIN_TARIFA } : { cotizacion };
}

export type RespuestaPedido = { mensaje?: string; cotizacion?: Cotizacion; irAlCarrito?: boolean };
const MENSAJES: Record<string, RespuestaPedido> = {
  carrito_vacio: { mensaje: "Tu carrito está vacío.", irAlCarrito: true },
  sin_existencia: { mensaje: "Otro cliente se llevó parte de lo que queda. Ajusta las cantidades en el carrito.", irAlCarrito: true },
  articulo_no_disponible: { mensaje: "Un artículo de tu carrito ya no está a la venta. Revísalo para continuar.", irAlCarrito: true },
  sin_cobertura: { mensaje: "Todavía no entregamos en esa dirección. Elige otra." },
  cupon_no_valido: { mensaje: "El cupón ya no se puede usar. Quítalo para continuar." },
  metodo_no_disponible: { mensaje: "Ese método de pago no está disponible para este pedido. Elige otro." },
  total_cambio: { mensaje: "El total cambió mientras comprabas. Revisa el nuevo total y confirma otra vez." },
  clave_usada: { mensaje: "Tu carrito cambió. Revisa el resumen y confirma otra vez." },
};

export async function crearPedido(_: RespuestaPedido, entrada: unknown): Promise<RespuestaPedido> {
  const r = esquemaPedido.safeParse(entrada);
  if (!r.success) return { mensaje: "Faltan datos del pedido. Revisa los pasos anteriores." };
  const d = r.data;
  const [porIp, porTelefono] = await Promise.all([permitir("pedido_ip", await ipCliente()), permitir("pedido_telefono", d.contacto.telefono)]);
  if (!porIp || !porTelefono) return { mensaje: DEMASIADOS };
  if (!metodoListo(d.metodo)) return MENSAJES.metodo_no_disponible;

  const [usuario, items] = await Promise.all([usuarioActual(), leerCarrito()]);
  const clave = usuario ? null : claveInvitado(d.clave);
  const entrega = { ...d.direccion, cupon: d.cupon, telefono: d.contacto.telefono };
  const conJuyendo = (await ajustesTienda()) !== null;
  if (conJuyendo && Object.keys(paraJuyendo(d.direccion)).length) return { mensaje: "Falta la cédula o el pasaporte de quien recibe. Ponlo en el paso Dirección." };
  // Con el carrito vacío puede ser el segundo toque de un pedido que ya se creó: la base lo resuelve.
  const envio = conJuyendo && items.length ? await cotizarConEnvio(items, usuario?.id ?? null, entrega) : null;
  if (envio?.cotizacion.sinTarifa) return { mensaje: SIN_TARIFA };
  const { data, error } = await clienteSecreto().rpc("create_order", {
    p: {
      key: d.clave, user_id: usuario?.id ?? null, guest_token_hash: clave && hashClave(clave),
      items: items.map((i) => ({ variant_id: i.id, quantity: i.cantidad })).sort((a, b) => a.variant_id.localeCompare(b.variant_id)),
      name: d.contacto.nombre, phone: d.contacto.telefono,
      municipality: d.direccion.municipio, sector: d.direccion.sector, street: d.direccion.calle, house_number: d.direccion.numero,
      reference: d.direccion.referencia, latitude: d.direccion.latitud, longitude: d.direccion.longitud,
      carrier: envio?.transporte ?? null, recipient_document: d.direccion.documento ?? null, postal_code: d.direccion.codigoPostal ?? null,
      method: d.metodo, coupon: d.cupon || null, expected_total: d.totalVisto,
      fiscal_requested: d.fiscal?.tipo ?? null, fiscal_tax_id: d.fiscal?.documento ?? null, fiscal_name: d.fiscal?.razon ?? null,
    },
  });
  if (error) {
    const conocido = MENSAJES[error.message];
    if (!conocido) {
      console.error("Crear pedido", error.code, error.message);
      return { mensaje: FALLO };
    }
    if (error.message === "clave_usada") refresh(); // la página entrega una clave nueva
    const cotizacion = items.length
      ? await cotizar(items, usuario?.id ?? null, entrega).catch(() => undefined)
      : undefined;
    return { ...conocido, cotizacion };
  }
  const pedido = data as { number: string; created: boolean };
  if (usuario && pedido.created) await completarPerfil(usuario, d.contacto);
  if (usuario && pedido.created && d.guardarDireccion) await guardarDireccionUsada(usuario.id, d.direccion, d.contacto.telefono, d.direccionId);
  if (!usuario) await vaciarCookie();
  redirect(`/pedidos/${pedido.number}?nuevo=1${clave ? `&clave=${clave}` : ""}`);
}

/** El pedido ya existe: si esto falla, no se le muestra un error de compra al cliente. */
async function guardarDireccionUsada(usuarioId: string, d: Direccion, telefono: string, id: string | null) {
  const db = await clienteSesion();
  const { data } = await db.from("municipalities").select("province_code").eq("code", d.municipio).single();
  if (!data) return console.error("Guardar dirección usada: municipio");
  const fila = {
    user_id: usuarioId, province_code: data.province_code, municipality_code: d.municipio, sector: d.sector, street: d.calle, house_number: d.numero, reference: d.referencia,
    phone: telefono, latitude: d.latitud, longitude: d.longitud, recipient_document: d.documento, postal_code: d.codigoPostal,
  };
  const { error } = id ? await db.from("addresses").update(fila).eq("id", id).eq("user_id", usuarioId) : await db.from("addresses").insert(fila);
  if (error) console.error("Guardar dirección usada", error.message);
}

export async function cancelarPedido(numero: string, clave?: string): Promise<{ mensaje?: string }> {
  const pedido = await pedidoAutorizado(String(numero), typeof clave === "string" ? clave : undefined);
  if (!pedido) return { mensaje: "No encontramos el pedido." };
  const { error } = await clienteSecreto().rpc("cancel_order", { p_order: pedido.id, p_user: pedido.usuarioId ?? undefined });
  refresh();
  return error ? { mensaje: error.message === "no_se_puede_cancelar" ? "Este pedido ya no se puede cancelar desde aquí." : FALLO } : {};
}

/** Pone en el carrito lo que sigue a la venta. Los precios se calculan de nuevo. */
export async function volverAPedir(numero: string, clave?: string): Promise<{ mensaje: string; agregados?: number }> {
  const pedido = await pedidoAutorizado(String(numero), typeof clave === "string" ? clave : undefined);
  if (!pedido) return { mensaje: "No encontramos el pedido." };
  const { data, error } = await clienteSecreto().from("order_items").select("variant_id, quantity").eq("order_id", pedido.id);
  if (error) return { mensaje: FALLO };
  const ids = data.flatMap((i) => (i.variant_id ? [i.variant_id] : []));
  const vivos = await clientePublico().from("product_variants").select("id").in("id", ids);
  if (vivos.error) return { mensaje: FALLO };
  const existe = new Set(vivos.data.map((v) => v.id));
  let agregados = 0;
  for (const i of data) if (i.variant_id && existe.has(i.variant_id) && (await agregarAlCarrito(i.variant_id, i.quantity)) === "ok") agregados++;
  if (agregados === data.length) redirect("/carrito");
  refresh();
  return { agregados, mensaje: agregados ? `Agregamos ${agregados} de ${data.length} artículos. Los demás ya no están disponibles.` : "Esos artículos ya no están a la venta." };
}

/* ---------- Comprobante de transferencia ----------
 * La foto va directo al almacenamiento privado con un permiso de un solo archivo: no pasa por el
 * servidor de la tienda, que en producción rechaza archivos grandes. */

const TIPOS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as const;
const MAX_ARCHIVO = 10 * 1024 * 1024;

export async function prepararComprobante(numero: string, clave: string | undefined, tipo: string, tamano: number): Promise<{ url: string; ruta: string } | { mensaje: string }> {
  const r = z.object({ tipo: z.enum(Object.keys(TIPOS) as [keyof typeof TIPOS]), tamano: z.number().int().positive().max(MAX_ARCHIVO) }).safeParse({ tipo, tamano });
  if (!r.success) return { mensaje: "Sube una foto JPG, PNG o WebP, o un PDF, de hasta 10 MB." };
  const pedido = await pedidoAutorizado(String(numero), typeof clave === "string" ? clave : undefined);
  if (!pedido || pedido.estado !== "pago_pendiente") return { mensaje: "Este pedido ya no recibe comprobantes." };
  if (!(await permitir("comprobante_pedido", pedido.id))) return { mensaje: DEMASIADOS };
  return (await permisoSubida("comprobantes", pedido.id, TIPOS[r.data.tipo])) ?? { mensaje: FALLO };
}

export async function confirmarComprobante(numero: string, clave: string | undefined, ruta: string): Promise<{ mensaje?: string }> {
  const pedido = await pedidoAutorizado(String(numero), typeof clave === "string" ? clave : undefined);
  if (!pedido || typeof ruta !== "string" || !new RegExp(`^${pedido.id}/[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`).test(ruta)) return { mensaje: "No encontramos el archivo." };
  const db = clienteSecreto();
  // Uno ya registrado no se vuelve a tocar: es la constancia del pago.
  const previo = await db.from("payment_proofs").select("id").eq("storage_path", ruta).maybeSingle();
  if (previo.error) return { mensaje: FALLO };
  if (previo.data) return {};
  const estado = await comprobarArchivo("comprobantes", ruta, true);
  if (estado !== "ok") return { mensaje: estado === "falta" ? "El archivo no llegó completo. Prueba otra vez." : "El archivo no es una foto ni un PDF válido." };
  const { error } = await db.rpc("submit_payment_proof", { p_order: pedido.id, p_path: ruta, p_user: pedido.usuarioId ?? undefined });
  if (error && error.code !== "23505") { // 23505: dos toques a la vez, ya quedó registrado
    await db.storage.from("comprobantes").remove([ruta]);
    return { mensaje: error.message === "demasiados_comprobantes" ? "Ya subiste varios comprobantes. Espera nuestra revisión." : "Este pedido ya no recibe comprobantes." };
  }
  refresh();
  return {};
}
