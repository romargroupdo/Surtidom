import { SITIO } from "@/lib/sitio";

/**
 * Avisos al cliente. Hoy se abren en WhatsApp con el mensaje escrito y tú tocas enviar.
 * Para enviar solos por la API de WhatsApp Business o por correo: implementa CanalAviso,
 * regístralo en CANALES y llámalo desde las acciones de pedidos.
 */
export type Plantilla = "confirmar" | "despacho" | "entrega" | "datos";
export type DatosAviso = { numero: string; nombre: string; telefono: string; total: string };
export interface CanalAviso {
  codigo: "whatsapp_api" | "correo";
  enviar(plantilla: Plantilla, datos: DatosAviso): Promise<{ enviado: boolean; referencia?: string }>;
}
export const CANALES: CanalAviso[] = [];

export const PLANTILLAS: Record<Plantilla, string> = { confirmar: "Confirmar pedido", despacho: "Avisar que va en camino", entrega: "Avisar entrega", datos: "Pedir cédula y ubicación" };
export const enlaceRastreo = (numero: string) => `${SITIO}/rastreo?pedido=${numero}`;
export function mensajeAviso(p: Plantilla, d: DatosAviso) {
  const hola = `Hola, ${d.nombre.trim().split(/\s+/)[0]}.`;
  const sigue = `Síguelo aquí: ${enlaceRastreo(d.numero)}`;
  if (p === "confirmar") return `${hola} Recibimos tu pedido ${d.numero} por ${d.total.replace("\u00a0", " ")}. ¿Nos confirmas que lo quieres recibir? ${sigue}`;
  if (p === "despacho") return `${hola} Tu pedido ${d.numero} va en camino. ${sigue}`;
  if (p === "datos") return `${hola} Para enviarte el pedido ${d.numero}, la mensajería nos pide la cédula o el pasaporte de quien recibe y la ubicación de la entrega. ¿Nos los mandas por aquí?`;
  return `${hola} Tu pedido ${d.numero} fue entregado. Gracias por comprar en surtidom.`;
}
export const enlaceWhatsapp = (telefono: string, mensaje = "") => `https://wa.me/1${telefono}${mensaje && `?text=${encodeURIComponent(mensaje)}`}`;
