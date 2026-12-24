import { aSlug, esquemaProducto, type ProductoValido } from "@/lib/validacion-panel";

/** Lee CSV de Excel o Google Sheets: coma o punto y coma, comillas y saltos dentro de comillas. */
export function leerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const primera = t.split(/\r?\n/, 1)[0];
  const sep = primera.split(";").length > primera.split(",").length ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [], celda = "", comillas = false;
  const cerrarFila = () => {
    fila.push(celda);
    if (fila.some((c) => c.trim())) filas.push(fila);
    fila = [];
    celda = "";
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c !== '"') celda += c;
      else if (t[i + 1] === '"') { celda += '"'; i++; }
      else comillas = false;
    } else if (c === '"' && !celda.trim()) { comillas = true; celda = ""; }
    else if (c === sep) { fila.push(celda); celda = ""; }
    else if (c === "\n") cerrarFila();
    else if (c !== "\r") celda += c;
  }
  if (comillas) throw new Error("Hay unas comillas sin cerrar");
  cerrarFila();
  return filas;
}
/** Evita que Excel ejecute como fórmula un texto escrito por otra persona. */
export const celdaCsv = (v: string | number | null | undefined) => {
  let t = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",;\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
export const aCsv = (filas: (string | number | null | undefined)[][]) => `\uFEFF${filas.map((f) => f.map(celdaCsv).join(",")).join("\r\n")}\r\n`;

export const COLUMNAS = ["producto", "categoria", "marca", "descripcion", "garantia", "variante", "sku", "codigo_barras", "precio", "costo", "oferta", "peso_gramos", "itbis", "minimo_mayor", "unidades_por_caja",
  "escala1_desde", "escala1_precio", "escala2_desde", "escala2_precio", "escala3_desde", "escala3_precio", "activo"] as const;
const OBLIGATORIAS = ["producto", "categoria", "sku", "precio"];

/** Lo que ya existe en la tienda, para no borrar lo que el archivo deja vacío. */
export type Existente = {
  id: string; slug: string; tipo: "simple" | "combo"; categoria: string; marca: string; descripcion: string; garantia: string; itbis: number; destacado: boolean; activo: boolean;
  minimo: number; porCaja: number | null;
  variantes: { id: string; sku: string; codigo: string; nombre: string; precio: string; oferta: string; ofertaDesde: string; ofertaHasta: string; costo: string; peso: number; activa: boolean; escalas: { desde: number; precio: string }[] }[];
};
export type FilaImportada = { slug: string; nombre: string; nuevo: boolean; variantes: number; datos: ProductoValido; existencias: { sku: string; almacen: string; cantidad: number }[] };
export type Revision = { productos: FilaImportada[]; errores: { linea: number; mensaje: string }[] };

/** Agrupa las filas por producto (cada fila es una variante) y valida todo antes de guardar nada. */
export function revisarImportacion(texto: string, ctx: { categorias: { id: string; name: string }[]; almacenes: { id: string; name: string }[]; existentes: Map<string, Existente>; skus: Map<string, string> }): Revision {
  const errores: Revision["errores"] = [], productos: FilaImportada[] = [];
  let filas: string[][];
  try {
    filas = leerCsv(texto);
  } catch (e) {
    return { productos, errores: [{ linea: 1, mensaje: (e as Error).message }] };
  }
  const titulos = (filas.shift() ?? []).map((t) => aSlug(t).replaceAll("-", "_"));
  const faltan = OBLIGATORIAS.filter((c) => !titulos.includes(c));
  if (faltan.length) return { productos, errores: [{ linea: 1, mensaje: `Faltan estas columnas: ${faltan.join(", ")}` }] };
  if (!filas.length) return { productos, errores: [{ linea: 2, mensaje: "El archivo no tiene productos" }] };
  if (filas.length > 1000) return { productos, errores: [{ linea: 1002, mensaje: "Máximo 1,000 filas por archivo" }] };
  const almacenDe = new Map(ctx.almacenes.map((a) => [`existencia_${aSlug(a.name).replaceAll("-", "_")}`, a.id]));
  const conocidas = new Set<string>([...COLUMNAS, ...almacenDe.keys()]);
  const extra = titulos.filter((t) => t && !conocidas.has(t));
  if (extra.length) errores.push({ linea: 1, mensaje: `No reconozco estas columnas: ${extra.join(", ")}` });

  const grupos = new Map<string, { linea: number; f: Record<string, string> }[]>();
  const vistos = new Map<string, number>();
  filas.forEach((celdas, i) => {
    const linea = i + 2;
    const f = Object.fromEntries(titulos.map((t, j) => [t, (celdas[j] ?? "").trim()]));
    const slug = aSlug(f.producto);
    if (!slug) return errores.push({ linea, mensaje: "Falta el nombre del producto" });
    if (f.sku && vistos.has(f.sku)) return errores.push({ linea, mensaje: `El SKU ${f.sku} ya está en la línea ${vistos.get(f.sku)}` });
    vistos.set(f.sku, linea);
    grupos.set(slug, [...(grupos.get(slug) ?? []), { linea, f }]);
  });

  for (const [slug, grupo] of grupos) {
    const { linea, f } = grupo[0];
    const mal = (mensaje: string, l = linea) => errores.push({ linea: l, mensaje });
    const previo = ctx.existentes.get(slug);
    if (previo?.tipo === "combo") { mal("Es un combo: edítalo desde el panel"); continue; }
    const cat = ctx.categorias.find((c) => aSlug(c.name) === aSlug(f.categoria));
    if (!cat) { mal(f.categoria ? `No existe la categoría "${f.categoria}"` : "Falta la categoría"); continue; }
    const existencias: FilaImportada["existencias"] = [];
    let falla = false;
    const variantes = grupo.map(({ linea: l, f: x }) => {
      const v = previo?.variantes.find((y) => y.sku === x.sku);
      const dueno = ctx.skus.get(x.sku);
      if (dueno && dueno !== previo?.id) { falla = true; mal(`El SKU ${x.sku} ya es de otro producto`, l); }
      const escalas = [1, 2, 3].flatMap((n) => (x[`escala${n}_desde`] || x[`escala${n}_precio`] ? [{ desde: x[`escala${n}_desde`] ?? "", precio: x[`escala${n}_precio`] ?? "" }] : []));
      for (const [col, almacen] of almacenDe) {
        if (!x[col] || v) continue; // la existencia inicial solo se usa al crear: repetir el archivo no la duplica
        if (!/^\d{1,6}$/.test(x[col])) { falla = true; mal(`La existencia "${x[col]}" no es un número entero`, l); }
        else if (Number(x[col])) existencias.push({ sku: x.sku, almacen, cantidad: Number(x[col]) });
      }
      return {
        id: v?.id, sku: x.sku, codigo: x.codigo_barras || v?.codigo, nombre: x.variante || v?.nombre || "Única", precio: x.precio, oferta: x.oferta || v?.oferta, ofertaDesde: v?.ofertaDesde, ofertaHasta: v?.ofertaHasta,
        costo: x.costo || v?.costo, peso: x.peso_gramos || v?.peso || 0, activa: v?.activa ?? true, escalas: escalas.length ? escalas : (v?.escalas ?? []), piezas: [],
      };
    });
    if (falla) continue;
    const r = esquemaProducto.safeParse({
      id: previo?.id, tipo: "simple", nombre: f.producto, categoria: cat.id, marca: f.marca || previo?.marca, descripcion: f.descripcion || previo?.descripcion || "", garantia: f.garantia || previo?.garantia || "",
      itbis: f.itbis?.replace("%", "") || (previo?.itbis ?? 18), destacado: previo?.destacado ?? false,
      activo: f.activo ? /^(si|sí|1|true|x)$/i.test(f.activo) : (previo?.activo ?? false),
      minimo: f.minimo_mayor || previo?.minimo || 1, porCaja: f.unidades_por_caja || previo?.porCaja || undefined, variantes,
    });
    if (!r.success) {
      const p = r.error.issues[0].path;
      mal(r.error.issues[0].message, p[0] === "variantes" && typeof p[1] === "number" ? grupo[p[1]].linea : linea);
      continue;
    }
    productos.push({ slug: previo?.slug ?? slug, nombre: f.producto, nuevo: !previo, variantes: variantes.length, datos: r.data, existencias });
  }
  return { productos, errores: errores.sort((a, b) => a.linea - b.linea) };
}
