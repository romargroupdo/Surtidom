"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { guardarProducto } from "@/acciones/panel/productos";
import { Area, Casilla, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import type { ProductoPanel } from "@/lib/producto-panel";

type Variante = { clave: number; id?: string; sku: string; codigo: string; nombre: string; precio: string; oferta: string; ofertaDesde: string; ofertaHasta: string; costo: string; peso: string; activa: boolean; escalas: { desde: string; precio: string }[]; piezas: { sku: string; cantidad: string }[] };
type Producto = { nombre: string; categoria: string; marca: string; descripcion: string; garantia: string; itbis: string; destacado: boolean; activo: boolean; minimo: string; porCaja: string; variantes: Variante[] };
const nueva = (clave: number, tipo: string): Variante => ({ clave, sku: "", codigo: "", nombre: "Única", precio: "", oferta: "", ofertaDesde: "", ofertaHasta: "", costo: "", peso: "0", activa: true, escalas: [], piezas: tipo === "combo" ? [{ sku: "", cantidad: "1" }] : [] });
const borrar = "grid size-12 shrink-0 place-items-center self-end rounded-full text-error hover:bg-suave";

export function EditorProducto({ inicial, tipo, categorias, marcas }: { inicial: ProductoPanel | null; tipo: "simple" | "combo"; categorias: { id: string; name: string }[]; marcas: string[] }) {
  const [p, setP] = useState<Producto>(() => inicial
    ? { ...inicial, itbis: String(inicial.itbis), minimo: String(inicial.minimo), porCaja: String(inicial.porCaja ?? ""), variantes: inicial.variantes.map((v, i) => ({ ...v, clave: i, peso: String(v.peso), escalas: v.escalas.map((e) => ({ desde: String(e.desde), precio: e.precio })), piezas: v.piezas.map((x) => ({ sku: x.sku, cantidad: String(x.cantidad) })) })) }
    : { nombre: "", categoria: "", marca: "", descripcion: "", garantia: "30 días por defecto de fábrica", itbis: "18", destacado: false, activo: false, minimo: "1", porCaja: "", variantes: [nueva(0, tipo)] });
  const [ejemplo, setEjemplo] = useState(inicial?.ejemplo ?? false);
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();
  const poner = (c: Partial<Producto>) => { setP((x) => ({ ...x, ...c })); setEstado({}); };
  const variante = (clave: number, c: Partial<Variante>) => poner({ variantes: p.variantes.map((v) => (v.clave === clave ? { ...v, ...c } : v)) });
  const guardar = () => iniciar(async () => {
    try {
      setEstado((await guardarProducto({ ...p, id: inicial?.id, tipo, variantes: p.variantes.map((v) => ({ ...v, clave: undefined })) }, ejemplo)) ?? {});
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e;
      setEstado({ mensaje: "No hubo conexión. Prueba otra vez." });
    }
  });

  return (
    <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      <Seccion titulo="Datos del producto">
        <Entrada etiqueta="Nombre" value={p.nombre} maxLength={160} onChange={(e) => poner({ nombre: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Selector etiqueta="Categoría" value={p.categoria} onChange={(e) => poner({ categoria: e.target.value })}><option value="">Elige una opción</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Selector>
          <Entrada etiqueta="Marca (opcional)" value={p.marca} list="marcas" maxLength={60} onChange={(e) => poner({ marca: e.target.value })} />
          <datalist id="marcas">{marcas.map((m) => <option key={m} value={m} />)}</datalist>
        </div>
        <Area etiqueta="Descripción" value={p.descripcion} maxLength={4000} onChange={(e) => poner({ descripcion: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Entrada etiqueta="Garantía" value={p.garantia} maxLength={200} onChange={(e) => poner({ garantia: e.target.value })} />
          <Entrada etiqueta="ITBIS (%)" inputMode="decimal" value={p.itbis} onChange={(e) => poner({ itbis: e.target.value })} ayuda="Incluido en el precio. Usa 0 si está exento." />
        </div>
        <Casilla etiqueta="Visible en la tienda" checked={p.activo} onChange={(e) => poner({ activo: e.target.checked })} />
        <Casilla etiqueta="Destacado en el inicio" checked={p.destacado} onChange={(e) => poner({ destacado: e.target.checked })} />
        {inicial?.ejemplo && <Casilla etiqueta="Sigue siendo EJEMPLO. Quita la marca si ya es un producto real; si no, se borra con los demás ejemplos." checked={ejemplo} onChange={(e) => setEjemplo(e.target.checked)} />}
      </Seccion>
      <Seccion titulo="Venta al por mayor">
        <div className="grid gap-4 sm:grid-cols-2">
          <Entrada etiqueta="Cantidad mínima" inputMode="numeric" value={p.minimo} onChange={(e) => poner({ minimo: e.target.value })} ayuda="Las variantes del mismo producto suman." />
          <Entrada etiqueta="Unidades por caja (opcional)" inputMode="numeric" value={p.porCaja} onChange={(e) => poner({ porCaja: e.target.value })} ayuda="Déjalo vacío si se vende por unidad." />
        </div>
      </Seccion>
      {p.variantes.map((v, i) => (
        <Seccion key={v.clave} titulo={p.variantes.length > 1 ? `Variante ${i + 1}: ${v.nombre || "sin nombre"}` : "Precio y datos"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada etiqueta="Variante" value={v.nombre} maxLength={80} onChange={(e) => variante(v.clave, { nombre: e.target.value })} ayuda="Color o tamaño. Si solo hay una, deja Única." />
            <Entrada etiqueta="SKU" value={v.sku} maxLength={60} onChange={(e) => variante(v.clave, { sku: e.target.value })} />
            <Entrada etiqueta="Precio al detalle (RD$)" inputMode="decimal" value={v.precio} onChange={(e) => variante(v.clave, { precio: e.target.value })} />
            <Entrada etiqueta="Costo (RD$)" inputMode="decimal" value={v.costo} onChange={(e) => variante(v.clave, { costo: e.target.value })} ayuda="Solo lo ve el administrador." />
            <Entrada etiqueta="Precio de oferta (opcional)" inputMode="decimal" value={v.oferta} onChange={(e) => variante(v.clave, { oferta: e.target.value })} />
            <Entrada etiqueta="Peso (gramos)" inputMode="numeric" value={v.peso} onChange={(e) => variante(v.clave, { peso: e.target.value })} />
            {v.oferta && <><Entrada etiqueta="La oferta empieza (opcional)" type="datetime-local" value={v.ofertaDesde} onChange={(e) => variante(v.clave, { ofertaDesde: e.target.value })} /><Entrada etiqueta="La oferta termina (opcional)" type="datetime-local" value={v.ofertaHasta} onChange={(e) => variante(v.clave, { ofertaHasta: e.target.value })} /></>}
            <Entrada etiqueta="Código de barras (opcional)" value={v.codigo} maxLength={60} onChange={(e) => variante(v.clave, { codigo: e.target.value })} />
          </div>
          {tipo === "combo" && (
            <fieldset className="space-y-3"><legend className="font-semibold">Piezas del combo</legend>
              {v.piezas.map((x, j) => (
                <div key={j} className="flex gap-2">
                  <Entrada etiqueta="SKU de la pieza" value={x.sku} className="flex-1" onChange={(e) => variante(v.clave, { piezas: v.piezas.map((y, k) => (k === j ? { ...y, sku: e.target.value } : y)) })} />
                  <Entrada etiqueta="Cantidad" inputMode="numeric" value={x.cantidad} className="w-24" onChange={(e) => variante(v.clave, { piezas: v.piezas.map((y, k) => (k === j ? { ...y, cantidad: e.target.value } : y)) })} />
                  <button type="button" aria-label={`Quitar pieza ${j + 1}`} className={borrar} onClick={() => variante(v.clave, { piezas: v.piezas.filter((_, k) => k !== j) })}><Trash2 aria-hidden className="size-5" /></button>
                </div>
              ))}
              <Boton type="button" variante="borde" onClick={() => variante(v.clave, { piezas: [...v.piezas, { sku: "", cantidad: "1" }] })}><Plus aria-hidden className="size-5" /> Agregar pieza</Boton>
            </fieldset>
          )}
          <fieldset className="space-y-3"><legend className="font-semibold">Precios al por mayor</legend>
            {v.escalas.map((x, j) => (
              <div key={j} className="flex gap-2">
                <Entrada etiqueta="Desde (unidades)" inputMode="numeric" value={x.desde} className="flex-1" onChange={(e) => variante(v.clave, { escalas: v.escalas.map((y, k) => (k === j ? { ...y, desde: e.target.value } : y)) })} />
                <Entrada etiqueta="Precio c/u (RD$)" inputMode="decimal" value={x.precio} className="flex-1" onChange={(e) => variante(v.clave, { escalas: v.escalas.map((y, k) => (k === j ? { ...y, precio: e.target.value } : y)) })} />
                <button type="button" aria-label={`Quitar escala ${j + 1}`} className={borrar} onClick={() => variante(v.clave, { escalas: v.escalas.filter((_, k) => k !== j) })}><Trash2 aria-hidden className="size-5" /></button>
              </div>
            ))}
            <p className="text-sm text-gris">Cada escala llega hasta donde empieza la siguiente. Solo la ven los negocios aprobados.</p>
            <Boton type="button" variante="borde" onClick={() => variante(v.clave, { escalas: [...v.escalas, { desde: "", precio: "" }] })}><Plus aria-hidden className="size-5" /> Agregar escala</Boton>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Casilla etiqueta="A la venta" checked={v.activa} onChange={(e) => variante(v.clave, { activa: e.target.checked })} />
            {!v.id && p.variantes.length > 1 && <Boton type="button" variante="texto" onClick={() => poner({ variantes: p.variantes.filter((x) => x.clave !== v.clave) })}>Quitar variante</Boton>}
          </div>
        </Seccion>
      ))}
      <Boton type="button" variante="borde" onClick={() => poner({ variantes: [...p.variantes, { ...nueva(Math.max(...p.variantes.map((v) => v.clave)) + 1, tipo), nombre: "", precio: p.variantes[0].precio, costo: p.variantes[0].costo, peso: p.variantes[0].peso, escalas: p.variantes[0].escalas }] })}><Plus aria-hidden className="size-5" /> Agregar variante</Boton>
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <BotonEnviar disabled={pendiente} className="w-full sm:w-auto">{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{inicial ? "Guardar producto" : "Crear producto"}</BotonEnviar>
    </form>
  );
}
