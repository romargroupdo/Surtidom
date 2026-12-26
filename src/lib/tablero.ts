import { periodos, type Reporte } from "@/lib/reportes";

type Punto = { t: string; pedidos: number; total: number; ganancia: number };
export type Tablero = Pick<Reporte, "totales" | "productos" | "zonas" | "clientes"> & {
  anterior: { pedidos: number; total: number; ganancia: number };
  serie: Punto[];
  serie_anterior: Punto[];
  categorias: { nombre: string; total: number }[];
  metodos: { nombre: string; pedidos: number; total: number }[];
};
export type Medida = "total" | "ganancia" | "pedidos";
type Valores = Record<Medida, number>;
/** Un tramo del gráfico: hora, día, semana o mes. `antes` es null si el período anterior no llega hasta ahí. */
export type Tramo = { corto: string; largo: string; ahora: Valores; antes: Valores | null };
export type Rango = { desde: string; hasta: string };

const DIA = 86_400_000;
const ms = (d: string) => Date.parse(d);
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const finDeMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const fecha = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("es-DO", { ...o, timeZone: "UTC" }); return (d: string) => f.format(ms(d)).replaceAll(".", ""); };
const diaCorto = fecha({ day: "numeric", month: "short" }), diaLargo = fecha({ weekday: "long", day: "numeric", month: "long" });
const mesCorto = fecha({ month: "short" }), mesLargo = fecha({ month: "long", year: "numeric" }), conAno = fecha({ day: "numeric", month: "short", year: "numeric" });
export const textoRango = (r: Rango) => (r.desde === r.hasta ? conAno(r.desde) : `${r.desde.slice(0, 4) === r.hasta.slice(0, 4) ? diaCorto(r.desde) : conAno(r.desde)} al ${conAno(r.hasta)}`);

/** Con qué se compara: mismo tramo del mes o del año anterior; si no, los mismos días justo antes. */
export function anteriorDe({ desde, hasta }: Rango): Rango {
  const [a, m, d] = desde.split("-").map(Number), [a2, m2, d2] = hasta.split("-").map(Number);
  if (d === 1 && a === a2 && m === m2) {
    const antes = new Date(Date.UTC(a, m - 2, 1)), y = antes.getUTCFullYear(), n = antes.getUTCMonth() + 1, fin = finDeMes(y, n);
    return { desde: iso(antes.getTime()), hasta: iso(Date.UTC(y, n - 1, d2 === finDeMes(a, m) ? fin : Math.min(d2, fin))) };
  }
  if (d === 1 && m === 1 && a === a2) return { desde: `${a - 1}-01-01`, hasta: iso(Date.UTC(a - 1, m2 - 1, Math.min(d2, finDeMes(a - 1, m2)))) };
  const n = ms(hasta) - ms(desde) + DIA;
  return { desde: iso(ms(desde) - n), hasta: iso(ms(desde) - DIA) };
}

const cero = (): Valores => ({ total: 0, ganancia: 0, pedidos: 0 });
type Caja = { corto: string; largo: string; valores: Valores };
const PASO = (dias: number) => (dias === 1 ? "hora" : dias <= 45 ? "dia" : dias <= 183 ? "semana" : "mes");
const hora = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

function cajas(serie: Punto[], { desde, hasta }: Rango, paso: ReturnType<typeof PASO>, horas: number): Caja[] {
  const lista: Caja[] = [], por = new Map(serie.map((p) => [p.t, p]));
  const sumar = (c: Caja, t: string) => { const p = por.get(t); if (p) for (const k of ["total", "ganancia", "pedidos"] as const) c.valores[k] += p[k]; };
  if (paso === "hora") {
    for (let h = 0; h < horas; h++) { const c = { corto: hora(h), largo: `${hora(h)} a ${hora((h + 1) % 24)}`, valores: cero() }; sumar(c, String(h).padStart(2, "0")); lista.push(c); }
    return lista;
  }
  let clave = "";
  for (let t = ms(desde), i = 0; t <= ms(hasta); t += DIA, i++) {
    const d = iso(t), k = paso === "dia" ? d : paso === "mes" ? d.slice(0, 7) : String(Math.floor(i / 7));
    if (k !== clave) {
      clave = k;
      const fin = iso(Math.min(t + 6 * DIA, ms(hasta)));
      lista.push({ corto: paso === "mes" ? mesCorto(d) : diaCorto(d), largo: paso === "dia" ? diaLargo(d) : paso === "mes" ? mesLargo(d) : `${diaCorto(d)} al ${diaCorto(fin)}`, valores: cero() });
    }
    sumar(lista[lista.length - 1], d);
  }
  return lista;
}

/** Tramos del gráfico, con ceros donde no hubo ventas. El día de hoy llega solo hasta la hora actual. */
export function tramos(r: Pick<Tablero, "serie" | "serie_anterior">, p: Rango, antes: Rango, ahora = Date.now()): Tramo[] {
  const paso = PASO((ms(p.hasta) - ms(p.desde)) / DIA + 1);
  const horas = p.hasta === periodos(ahora).hoy.hasta ? new Date(ahora - 4 * 3_600_000).getUTCHours() + 1 : 24;
  const b = cajas(r.serie_anterior, antes, paso, horas);
  return cajas(r.serie, p, paso, horas).map((c, i) => ({ corto: c.corto, largo: c.largo, ahora: c.valores, antes: b[i]?.valores ?? null }));
}

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
/** Venta promedio de cada día de la semana, de lunes a domingo. Vacío si hay menos de dos semanas: no sería un promedio. */
export function porDiaSemana(serie: Punto[], { desde, hasta }: Rango): { nombre: string; total: number }[] {
  if ((ms(hasta) - ms(desde)) / DIA < 13) return [];
  const suma = Array(7).fill(0), veces = Array(7).fill(0);
  for (let t = ms(desde); t <= ms(hasta); t += DIA) veces[new Date(t).getUTCDay()]++;
  for (const p of serie) suma[new Date(ms(p.t)).getUTCDay()] += p.total;
  return [1, 2, 3, 4, 5, 6, 0].map((d) => ({ nombre: DIAS[d], total: Math.round(suma[d] / veces[d]) }));
}

/** Cambio en porcentaje. null si antes no hubo nada con qué comparar. */
export const cambio = (ahora: number, antes: number) => (antes > 0 ? Math.round(((ahora - antes) / antes) * 1000) / 10 : null);

/** Deja los primeros y suma el resto en "Otras". */
export function conOtras<T extends { nombre: string; total: number }>(filas: T[], max = 6): { nombre: string; total: number }[] {
  return filas.length <= max ? filas : [...filas.slice(0, max - 1), { nombre: "Otras", total: filas.slice(max - 1).reduce((s, x) => s + x.total, 0) }];
}

/** Marcas redondas del eje, siempre con el cero. */
export function marcas(min: number, max: number, enteros = false): number[] {
  const alto = Math.max(max, 0) - Math.min(min, 0) || (enteros ? 4 : 400_000), bruto = alto / 4, base = 10 ** Math.floor(Math.log10(bruto));
  let paso = [1, 2, 2.5, 5, 10].map((x) => x * base).find((x) => x >= bruto) ?? 10 * base;
  if (enteros) paso = Math.max(1, Math.ceil(paso));
  const lista: number[] = [];
  for (let i = Math.floor(Math.min(min, 0) / paso); i * paso < Math.max(max, 0) || i <= 0; i++) lista.push(i * paso);
  lista.push(lista[lista.length - 1] + paso);
  return lista;
}
/** Pesos abreviados para el eje: 1250000 centavos -> "12.5 mil". */
export function pesosCortos(centavos: number, tope = centavos): string {
  const p = centavos / 100, t = Math.abs(tope) / 100, n = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return p === 0 ? "0" : t >= 1_000_000 ? `${n(p / 1_000_000)} M` : t >= 10_000 ? `${n(p / 1000)} mil` : n(p);
}
