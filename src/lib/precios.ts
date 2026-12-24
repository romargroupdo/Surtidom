/**
 * Motor de precios para mostrar en pantalla. Es el gemelo de private.price_lines (SQL),
 * que decide lo que se cobra. tests/seguridad/precios.test.ts comprueba que den lo mismo.
 */
export type Regla = "detalle" | "oferta" | "escala" | "especial";
export type Escala = { desde: number; hasta: number | null; precio: number };
/** Solo lo recibe un negocio aprobado. */
export type PreciosMayor = {
  minimo: number;
  /** Unidades por caja si se vende por caja; null si se vende por unidad. */
  porCaja: number | null;
  escalas: Escala[];
  especial: number | null;
};
export type Consulta = {
  /** Precio al detalle, en centavos. */
  detalle: number;
  /** Oferta activa, o el mismo detalle si no hay. */
  vigente: number;
  cantidad: number;
  /** Suma de todas las variantes del producto. Por defecto, la cantidad de esta línea. */
  cantidadProducto?: number;
  mayor?: PreciosMayor | null;
};

export function precioUnitario({ detalle, vigente, cantidad, cantidadProducto = cantidad, mayor }: Consulta): { precio: number; regla: Regla } {
  const alDetalle = { precio: vigente, regla: vigente < detalle ? "oferta" : "detalle" } as const;
  if (!mayor || cantidadProducto < mayor.minimo) return alDetalle;
  if (mayor.porCaja && cantidad % mayor.porCaja !== 0) return alDetalle;

  const escala = mayor.escalas.find((e) => cantidadProducto >= e.desde && cantidadProducto <= (e.hasta ?? Infinity));
  const precio = mayor.especial ?? escala?.precio;
  if (precio === undefined || precio >= vigente) return alDetalle;
  return { precio, regla: mayor.especial !== null ? "especial" : "escala" };
}

/** Lo que falta para pagar menos por unidad: "Agrega 4 más y paga RD$ 135 c/u". */
export function siguienteAhorro(c: Consulta): { faltan: number; precio: number } | null {
  if (!c.mayor) return null;
  const actual = precioUnitario(c).precio;
  const { minimo, porCaja, escalas } = c.mayor;
  const otras = (c.cantidadProducto ?? c.cantidad) - c.cantidad;
  const metas = [minimo, ...escalas.map((e) => Math.max(e.desde, minimo))].sort((a, b) => a - b);
  for (const meta of metas) {
    let cantidad = Math.max(meta - otras, 1);
    if (porCaja) cantidad = Math.ceil(cantidad / porCaja) * porCaja;
    if (cantidad <= c.cantidad) continue;
    const { precio } = precioUnitario({ ...c, cantidad, cantidadProducto: cantidad + otras });
    if (precio < actual) return { faltan: cantidad - c.cantidad, precio };
  }
  return null;
}

/** ITBIS incluido en un precio al público, en centavos. */
export const itbisIncluido = (totalCentavos: number, tasa: number) => totalCentavos - Math.round(totalCentavos / (1 + tasa));
