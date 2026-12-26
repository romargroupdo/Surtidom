import { aCsv } from "@/lib/csv";
import { ESTADO_PEDIDO, fechaHora } from "@/lib/formato";

type Grupo = { nombre: string; pedidos: number; total: number; ganancia: number; despachados: number; rechazados: number };
export type Reporte = {
  totales: { pedidos: number; total: number; itbis: number; costo: number; envio: number; comision: number; ganancia: number; sin_costo: number; gasto_devueltos: number; despachados: number; rechazados: number };
  productos: { producto: string; variante: string; sku: string; unidades: number; devueltas: number; total: number; margen: number; sin_costo: boolean }[];
  zonas: Grupo[];
  clientes: Grupo[];
  pedidos: { numero: string; fecha: string; estado: keyof typeof ESTADO_PEDIDO; cliente: string; zona: string; total: number; itbis: number; costo: number; envio: number; comision: number; ganancia: number; sin_costo: boolean }[];
};
export const CLIENTE: Record<string, string> = { negocio: "Negocios", persona: "Personas con cuenta", invitado: "Invitados" };
export const TIPOS_REPORTE = ["productos", "zonas", "clientes", "pedidos"] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];

const DIA = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const valida = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && iso(Date.parse(v)) === v;

/** Períodos rápidos según la fecha de Santo Domingo (UTC-4, sin horario de verano). */
export function periodos(ahora = Date.now()) {
  const hoy = iso(ahora - 4 * 3_600_000), [a, m] = hoy.split("-").map(Number);
  return {
    hoy: { desde: hoy, hasta: hoy, texto: "Hoy" },
    semana: { desde: iso(Date.parse(hoy) - 6 * DIA), hasta: hoy, texto: "Últimos 7 días" },
    treinta: { desde: iso(Date.parse(hoy) - 29 * DIA), hasta: hoy, texto: "Últimos 30 días" },
    mes: { desde: `${hoy.slice(0, 8)}01`, hasta: hoy, texto: "Este mes" },
    anterior: { desde: iso(Date.UTC(a, m - 2, 1)), hasta: iso(Date.UTC(a, m - 1, 0)), texto: "Mes pasado" },
    ano: { desde: `${a}-01-01`, hasta: hoy, texto: "Este año" },
  };
}
/** Fechas de la dirección. Sin fechas usa este mes; si no sirven, lo dice en vez de cambiarlas en silencio. */
export function leerPeriodo(desde: unknown, hasta: unknown, ahora = Date.now()): { desde: string; hasta: string; error?: string } {
  const { mes } = periodos(ahora), base = { desde: mes.desde, hasta: mes.hasta };
  if (!desde && !hasta) return base;
  if (!valida(desde) || !valida(hasta)) return { ...base, error: "Elige las dos fechas. Mientras tanto ves este mes." };
  if (hasta < desde) return { ...base, error: "La fecha final va después de la inicial. Mientras tanto ves este mes." };
  if (Date.parse(hasta) - Date.parse(desde) > 366 * DIA) return { ...base, error: "Elige un período de un año o menos. Mientras tanto ves este mes." };
  return { desde, hasta };
}
export const tasa = (parte: number, todo: number) => (todo ? `${((parte / todo) * 100).toFixed(1).replace(/\.0$/, "")}%` : "Sin despachos");

/** Montos en pesos con dos decimales y sin "RD$", para sumarlos en Excel. */
export function reporteCsv(r: Reporte, tipo: TipoReporte): string {
  const p = (c: number) => Number((c / 100).toFixed(2));
  if (tipo === "productos")
    return aCsv([["producto", "variante", "sku", "unidades", "devueltas", "venta_con_itbis", "margen", "falta_costo"], ...r.productos.map((x) => [x.producto, x.variante, x.sku, x.unidades, x.devueltas, p(x.total), p(x.margen), x.sin_costo ? "si" : "no"])]);
  if (tipo === "pedidos")
    return aCsv([["pedido", "fecha", "estado", "cliente", "zona", "venta_con_itbis", "itbis", "costo", "envio_que_pagas", "comisiones", "ganancia", "falta_costo"],
      ...r.pedidos.map((x) => [x.numero, fechaHora(x.fecha), ESTADO_PEDIDO[x.estado], CLIENTE[x.cliente], x.zona, p(x.total), p(x.itbis), p(x.costo), p(x.envio), p(x.comision), p(x.ganancia), x.sin_costo ? "si" : "no"])]);
  return aCsv([[tipo === "zonas" ? "zona" : "tipo_de_cliente", "pedidos", "venta_con_itbis", "ganancia", "despachados", "rechazados"],
    ...r[tipo].map((x) => [tipo === "zonas" ? x.nombre : CLIENTE[x.nombre], x.pedidos, p(x.total), p(x.ganancia), x.despachados, x.rechazados])]);
}
