const pesos = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 125000 -> "RD$ 1,250.00", con espacio duro para que no se parta en dos líneas. */
export function dinero(centavos: number): string {
  const signo = centavos < 0 ? "-" : "";
  return `${signo}RD$\u00a0${pesos.format(Math.abs(centavos) / 100)}`;
}

/** Para la tienda; el panel usa siempre dos decimales: 125000 -> "RD$ 1,250". Si tiene centavos, los muestra. */
export const dineroCorto = (centavos: number) => dinero(centavos).replace(/\.00$/, "");

/** "8095551234" -> "809-555-1234" */
export const telefono = (t: string) => t.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

export const plazo = (min: number, max: number) =>
  max === 0 ? "Entrega el mismo día" : min === 0 ? `Entrega el mismo día o en ${max} ${max === 1 ? "día" : "días"}` : min === max ? `Entrega en ${min} ${min === 1 ? "día" : "días"}` : `Entrega en ${min} a ${max} días`;

export const METODO_ENVIO = { motorista: "Motorista", moto_app: "Envío en moto", paqueteria: "Paquetería a domicilio", juyendo: "Envío con Juyendo" } as const;

export const ESTADO_PEDIDO = {
  pago_pendiente: "Pago pendiente", recibido: "Recibido", confirmado: "Confirmado", preparando: "Preparando", despachado: "Despachado",
  en_camino: "En camino", entregado: "Entregado", intento_fallido: "Intento fallido", cancelado: "Cancelado", devuelto: "Devuelto",
} as const;

export const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat("es-DO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Santo_Domingo",
  }).format(new Date(iso));
