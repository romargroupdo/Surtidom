import "server-only";
import type { TipoFiscal } from "@/lib/validacion";

/**
 * Interfaz para conectar Alanube (e-CF). Por ahora solo se guarda la solicitud en fiscal_documents
 * con estado "no_emitido". No se emite ni se simula ningún comprobante.
 */
export interface ProveedorFiscal {
  emitir(solicitud: {
    pedidoId: string; tipo: TipoFiscal; documento: string; razonSocial: string;
    lineas: { nombre: string; cantidad: number; precioCentavos: number; itbisCentavos: number; tasaItbis: number }[];
    totalCentavos: number;
  }): Promise<{ referencia: string; estado: "en_proceso" | "emitido" }>;
  consultar(referencia: string): Promise<{ estado: "en_proceso" | "emitido" | "error"; mensaje?: string }>;
}
