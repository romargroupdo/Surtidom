import "server-only";

/**
 * Interfaz para una pasarela con tarjeta (Azul o CardNET). Los datos de la tarjeta se escriben
 * siempre en la página de la pasarela: aquí nunca se reciben ni se guardan.
 *
 * Para conectar una: implementa esta interfaz, regístrala en PROVEEDORES, permite "tarjeta" en
 * create_order (SQL) y marca el método como configurado y activo. Hasta entonces no se muestra.
 */
export interface ProveedorPago {
  /** true solo si están todas sus credenciales en el servidor. */
  configurado(): boolean;
  /** Dirección de la pasarela a la que se envía al cliente. */
  iniciar(pago: { pedidoId: string; numero: string; totalCentavos: number; volver: string }): Promise<{ url: string }>;
  /** Comprueba la firma del aviso de la pasarela. Es la única vía para aprobar un pago con tarjeta. */
  verificarAviso(peticion: Request): Promise<{ referencia: string; numero: string; totalCentavos: number; aprobado: boolean }>;
}

export const PROVEEDORES: Record<string, ProveedorPago> = {};

/** Transferencia y pago al recibir no usan pasarela; cualquier otro método necesita un proveedor listo. */
export const metodoListo = (codigo: string) =>
  codigo === "transferencia" || codigo === "contra_entrega" || Boolean(PROVEEDORES[codigo]?.configurado());
