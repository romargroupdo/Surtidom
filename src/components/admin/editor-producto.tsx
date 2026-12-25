"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { guardarProducto } from "@/acciones/panel/productos";
import { buscarArticulos } from "@/acciones/panel/inventario";
import { Area, Casilla, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { Ganas } from "@/components/admin/ganas";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { alCambiarCosto, conGanancia, conPrecio, type Margen } from "@/lib/ganancia";
import { CANTIDADES, GANANCIAS, GARANTIAS, ITBIS, PESOS, POR_CAJA, VARIANTES } from "@/lib/opciones";
import { aSlug } from "@/lib/validacion-panel";
import type { ProductoPanel } from "@/lib/producto-panel";

type Escala = Margen & { desde: string };
type Variante = Margen & { clave: number; id?: string; sku: string; codigo: string; nombre: string; oferta: string; ofertaDesde: string; ofertaHasta: string; costo: string; peso: string; activa: boolean; escalas: Escala[]; piezas: { sku: string; cantidad: string }[] };
type Producto = { nombre: string; categoria: string; marca: string; descripcion: string; garantia: string; itbis: string; destacado: boolean; activo: boolean; minimo: string; porCaja: string; variantes: Variante[] };
const SIN_PRECIO: Margen = { precio: "", ganancia: "", manda: "precio" };
const nueva = (clave: number, tipo: string): Variante => ({ clave, sku: "", codigo: "", nombre: "Única", ...SIN_PRECIO, oferta: "", ofertaDesde: "", ofertaHasta: "", costo: "", peso: "0", activa: true, escalas: [{ desde: "1", ...SIN_PRECIO }], piezas: tipo === "combo" ? [{ sku: "", cantidad: "1" }] : [] });
const piezas = async (q: string) => (await buscarArticulos(q)).map((a) => ({ valor: a.sku, texto: a.nombre, detalle: a.sku }));
const borrar = "grid size-12 shrink-0 place-items-center self-end rounded-full text-error hover:bg-suave";

export function EditorProducto({ inicial, tipo, categorias, marcas }: { inicial: ProductoPanel | null; tipo: "simple" | "combo"; categorias: { id: string; name: string }[]; marcas: string[] }) {
  const [p, setP] = useState<Producto>(() => inicial
    ? { ...inicial, itbis: String(inicial.itbis), minimo: String(inicial.minimo), porCaja: String(inicial.porCaja ?? ""), variantes: inicial.variantes.map((v, i) => ({ ...v, ...conPrecio(v.precio, v.costo, String(inicial.itbis)), clave: i, peso: String(v.peso), escalas: v.escalas.map((e) => ({ desde: String(e.desde), ...conPrecio(e.precio, v.costo, String(inicial.itbis)) })), piezas: v.piezas.map((x) => ({ sku: x.sku, cantidad: String(x.cantidad) })) })) }
    : { nombre: "", categoria: "", marca: "", descripcion: "", garantia: "30 días por defecto de fábrica", itbis: "18", destacado: false, activo: false, minimo: "1", porCaja: "", variantes: [nueva(0, tipo)] });
  const [ejemplo, setEjemplo] = useState(inicial?.ejemplo ?? false);
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();
  const poner = (c: Partial<Producto>) => { setP((x) => ({ ...x, ...c })); setEstado({}); };
  const variante = (clave: number, c: Partial<Variante>) => poner({ variantes: p.variantes.map((v) => (v.clave === clave ? { ...v, ...c } : v)) });
  // Un cambio de costo o de ITBIS mueve lo que no se escribió a mano: el precio o la ganancia.
  const recalcular = (v: Variante, costo: string, itbis: string): Variante => ({ ...v, costo, ...alCambiarCosto(v, costo, itbis), escalas: v.escalas.map((e) => ({ ...e, ...alCambiarCosto(e, costo, itbis) })) });
  const escala = (v: Variante, j: number, c: Partial<Escala>) => variante(v.clave, { escalas: v.escalas.map((y, k) => (k === j ? { ...y, ...c } : y)) });
  // La primera escala empieza donde empieza la venta al por mayor, mientras no se cambie a mano.
  const minimo = (m: string) => poner({ minimo: m, variantes: p.variantes.map((v) => ({ ...v, escalas: v.escalas.map((e, j) => (j === 0 && e.desde === p.minimo ? { ...e, desde: m } : e)) })) });
  const skuDe = (v: Variante) => aSlug(`${p.nombre} ${v.nombre === "Única" ? "" : v.nombre}`).slice(0, 60).replace(/-$/, "").toUpperCase();
  const guardar = () => iniciar(async () => {
    try {
      setEstado((await guardarProducto({ ...p, id: inicial?.id, tipo, variantes: p.variantes.map((v) => ({ ...v, clave: undefined, escalas: v.escalas.filter((e) => e.precio.trim() || e.ganancia.trim()).map(({ desde, precio }) => ({ desde, precio })) })) }, ejemplo)) ?? {});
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
          <EntradaLista etiqueta="Marca (opcional)" opciones={marcas.map((valor) => ({ valor }))} value={p.marca} maxLength={60} onChange={(e) => poner({ marca: e.target.value })} />
        </div>
        <Area etiqueta="Descripción" value={p.descripcion} maxLength={4000} onChange={(e) => poner({ descripcion: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <EntradaLista etiqueta="Garantía" opciones={GARANTIAS} value={p.garantia} maxLength={200} onChange={(e) => poner({ garantia: e.target.value })} />
          <EntradaLista etiqueta="ITBIS (%)" opciones={ITBIS} inputMode="decimal" value={p.itbis} onChange={(e) => poner({ itbis: e.target.value, variantes: p.variantes.map((v) => recalcular(v, v.costo, e.target.value)) })} ayuda="Incluido en el precio. Usa 0 si está exento." />
        </div>
        <Casilla etiqueta="Visible en la tienda" checked={p.activo} onChange={(e) => poner({ activo: e.target.checked })} />
        <Casilla etiqueta="Destacado en el inicio" checked={p.destacado} onChange={(e) => poner({ destacado: e.target.checked })} />
        {inicial?.ejemplo && <Casilla etiqueta="Sigue siendo EJEMPLO. Quita la marca si ya es un producto real; si no, se borra con los demás ejemplos." checked={ejemplo} onChange={(e) => setEjemplo(e.target.checked)} />}
      </Seccion>
      <Seccion titulo="Venta al por mayor">
        <div className="grid gap-4 sm:grid-cols-2">
          <EntradaLista etiqueta="Cantidad mínima" opciones={CANTIDADES} inputMode="numeric" value={p.minimo} onChange={(e) => minimo(e.target.value)} ayuda="Las variantes del mismo producto suman." />
          <EntradaLista etiqueta="Unidades por caja (opcional)" opciones={POR_CAJA} inputMode="numeric" value={p.porCaja} onChange={(e) => poner({ porCaja: e.target.value })} ayuda="Déjalo vacío si se vende por unidad." />
        </div>
      </Seccion>
      {p.variantes.map((v, i) => (
        <Seccion key={v.clave} titulo={p.variantes.length > 1 ? `Variante ${i + 1}: ${v.nombre || "sin nombre"}` : "Precio y datos"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <EntradaLista etiqueta="Variante" opciones={VARIANTES} value={v.nombre} maxLength={80} onChange={(e) => variante(v.clave, { nombre: e.target.value })} ayuda="Color o tamaño. Si solo hay una, deja Única." />
            <EntradaLista etiqueta="SKU" opciones={skuDe(v) ? [{ valor: skuDe(v), detalle: "Sugerido por el nombre" }] : []} ayuda="Tu código para este artículo. No se puede repetir." value={v.sku} maxLength={60} onChange={(e) => variante(v.clave, { sku: e.target.value })} />
            <EntradaLista etiqueta="Peso (gramos)" opciones={PESOS} inputMode="numeric" value={v.peso} onChange={(e) => variante(v.clave, { peso: e.target.value })} />
          </div>
          <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="mb-3 font-semibold">Costo y precio para clientes finales</legend>
            <Entrada etiqueta="Costo (RD$)" inputMode="decimal" value={v.costo} onChange={(e) => variante(v.clave, recalcular(v, e.target.value, p.itbis))} ayuda="Lo que te cuesta cada unidad. Solo lo ve el administrador." />
            <EntradaLista etiqueta="Ganancia clientes finales (%)" inputMode="decimal" opciones={GANANCIAS} value={v.ganancia} onChange={(e) => variante(v.clave, conGanancia(e.target.value, v, v.costo, p.itbis))} ayuda={v.costo.trim() ? "Sobre el costo. Calcula el precio." : "Escribe primero el costo."} />
            <Entrada etiqueta="Precio al detalle (RD$)" inputMode="decimal" value={v.precio} onChange={(e) => variante(v.clave, conPrecio(e.target.value, v.costo, p.itbis))} ayuda={<>Con ITBIS incluido. <Ganas costo={v.costo} precio={v.precio} itbis={p.itbis} /></>} />
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada etiqueta="Precio de oferta (opcional)" inputMode="decimal" value={v.oferta} onChange={(e) => variante(v.clave, { oferta: e.target.value })} ayuda={<Ganas costo={v.costo} precio={v.oferta} itbis={p.itbis} />} />
            {v.oferta && <><Entrada etiqueta="La oferta empieza (opcional)" type="datetime-local" value={v.ofertaDesde} onChange={(e) => variante(v.clave, { ofertaDesde: e.target.value })} /><Entrada etiqueta="La oferta termina (opcional)" type="datetime-local" value={v.ofertaHasta} onChange={(e) => variante(v.clave, { ofertaHasta: e.target.value })} /></>}
            <Entrada etiqueta="Código de barras (opcional)" value={v.codigo} maxLength={60} onChange={(e) => variante(v.clave, { codigo: e.target.value })} />
          </div>
          {tipo === "combo" && (
            <fieldset className="space-y-3"><legend className="font-semibold">Piezas del combo</legend>
              {v.piezas.map((x, j) => (
                <div key={j} className="flex gap-2">
                  <EntradaLista etiqueta="SKU de la pieza" buscar={piezas} value={x.sku} className="flex-1" onChange={(e) => variante(v.clave, { piezas: v.piezas.map((y, k) => (k === j ? { ...y, sku: e.target.value } : y)) })} />
                  <Entrada etiqueta="Cantidad" inputMode="numeric" value={x.cantidad} className="w-24" onChange={(e) => variante(v.clave, { piezas: v.piezas.map((y, k) => (k === j ? { ...y, cantidad: e.target.value } : y)) })} />
                  <button type="button" aria-label={`Quitar pieza ${j + 1}`} className={borrar} onClick={() => variante(v.clave, { piezas: v.piezas.filter((_, k) => k !== j) })}><Trash2 aria-hidden className="size-5" /></button>
                </div>
              ))}
              <Boton type="button" variante="borde" onClick={() => variante(v.clave, { piezas: [...v.piezas, { sku: "", cantidad: "1" }] })}><Plus aria-hidden className="size-5" /> Agregar pieza</Boton>
            </fieldset>
          )}
          <fieldset className="space-y-3"><legend className="font-semibold">Precios para empresas</legend>
            {v.escalas.map((x, j) => (
              <div key={j} className="grid gap-4 rounded-2xl bg-suave p-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <EntradaLista etiqueta="Desde (unidades)" inputMode="numeric" opciones={CANTIDADES} value={x.desde} onChange={(e) => escala(v, j, { desde: e.target.value })} />
                <EntradaLista etiqueta="Ganancia empresas (%)" inputMode="decimal" opciones={GANANCIAS} value={x.ganancia} onChange={(e) => escala(v, j, conGanancia(e.target.value, x, v.costo, p.itbis))} />
                <Entrada etiqueta="Precio c/u (RD$)" inputMode="decimal" value={x.precio} onChange={(e) => escala(v, j, conPrecio(e.target.value, v.costo, p.itbis))} ayuda={<Ganas costo={v.costo} precio={x.precio} itbis={p.itbis} />} />
                <button type="button" aria-label={`Quitar escala ${j + 1}`} className="grid size-12 shrink-0 place-items-center justify-self-end rounded-full text-error hover:bg-borde sm:mt-7" onClick={() => variante(v.clave, { escalas: v.escalas.filter((_, k) => k !== j) })}><Trash2 aria-hidden className="size-5" /></button>
              </div>
            ))}
            <p className="text-sm text-gris">Cada escala llega hasta donde empieza la siguiente. Solo la ven los negocios aprobados. Déjala vacía si no lo vendes al por mayor.</p>
            <Boton type="button" variante="borde" onClick={() => variante(v.clave, { escalas: [...v.escalas, { desde: "", ...SIN_PRECIO }] })}><Plus aria-hidden className="size-5" /> Agregar escala</Boton>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Casilla etiqueta="A la venta" checked={v.activa} onChange={(e) => variante(v.clave, { activa: e.target.checked })} />
            {!v.id && p.variantes.length > 1 && <Boton type="button" variante="texto" onClick={() => poner({ variantes: p.variantes.filter((x) => x.clave !== v.clave) })}>Quitar variante</Boton>}
          </div>
        </Seccion>
      ))}
      <Boton type="button" variante="borde" onClick={() => poner({ variantes: [...p.variantes, { ...nueva(Math.max(...p.variantes.map((v) => v.clave)) + 1, tipo), nombre: "", precio: p.variantes[0].precio, ganancia: p.variantes[0].ganancia, manda: p.variantes[0].manda, costo: p.variantes[0].costo, peso: p.variantes[0].peso, escalas: p.variantes[0].escalas }] })}><Plus aria-hidden className="size-5" /> Agregar variante</Boton>
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <BotonEnviar disabled={pendiente} className="w-full sm:w-auto">{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{inicial ? "Guardar producto" : "Crear producto"}</BotonEnviar>
    </form>
  );
}
