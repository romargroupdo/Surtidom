import { Etiqueta } from "@/components/ui/basicos";
import { ESTADO_PEDIDO } from "@/lib/formato";

export const EstadoPedido = ({ estado }: { estado: keyof typeof ESTADO_PEDIDO }) => (
  <Etiqueta tono={estado === "entregado" ? "exito" : estado === "intento_fallido" ? "error" : estado === "cancelado" || estado === "devuelto" ? "neutro" : "amarillo"}>{ESTADO_PEDIDO[estado]}</Etiqueta>
);
export const METODO_PAGO: Record<string, string> = { transferencia: "Transferencia", contra_entrega: "Pago al recibir", tarjeta: "Tarjeta" };
export const ESTADO_PAGO = { pendiente: "Pendiente", en_revision: "En revisión", aprobado: "Pagado", rechazado: "Rechazado", reembolsado: "Reembolsado" } as const;
export const ESTADO_DEVOLUCION = { solicitada: "Por recibir", recibida: "Por revisar", apta: "Volvió a existencia", no_apta: "No apta", rechazada: "Rechazada" } as const;
export const ESTADO_TRASLADO = { pendiente: "Por enviar", en_transito: "En camino", recibido: "Recibido", cancelado: "Cancelado" } as const;
