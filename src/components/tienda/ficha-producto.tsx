"use client";

import Image from "next/image";
import { Suspense, use, useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { BotonAgregar } from "@/components/tienda/agregar";
import { Contador } from "@/components/ui/contador";
import { Aviso, cx, Etiqueta } from "@/components/ui/basicos";
import type { DatosMayor, Producto } from "@/lib/catalogo";
import { dineroCorto } from "@/lib/formato";
import { precioUnitario, siguienteAhorro, type PreciosMayor } from "@/lib/precios";
import { urlArchivo } from "@/lib/sitio";

const EXISTENCIA = {
  disponible: { tono: "exito", texto: "Disponible" },
  pocas: { tono: "amarillo", texto: "Quedan pocas" },
  agotado: { tono: "neutro", texto: "Agotado" },
} as const;

type Variante = Producto["variantes"][number];

/** El precio al detalle llega de inmediato; el precio del negocio se completa al leer la sesión. */
export function FichaProducto({ producto: p, mayor, acciones, children }: { producto: Producto; mayor: Promise<DatosMayor | null>; acciones: ReactNode; children: ReactNode }) {
  const [variante, setVariante] = useState<Variante>(p.variantes.find((v) => v.existencia !== "agotado") ?? p.variantes[0]);
  const [foto, setFoto] = useState(() => Math.max(p.imagenes.findIndex((i) => i.varianteId === variante.id), 0));
  const [cantidad, setCantidad] = useState(1);
  const imagen = p.imagenes[foto];

  function elegir(v: Variante) {
    setVariante(v);
    const i = p.imagenes.findIndex((x) => x.varianteId === v.id);
    if (i >= 0) setFoto(i);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
      <div className="min-w-0 space-y-3">
        <div className="relative aspect-square overflow-hidden rounded-banner bg-suave">
          {imagen ? (
            <Image key={imagen.id} src={urlArchivo("productos", imagen.ruta)} alt={imagen.alt} fill sizes="(min-width: 1024px) 560px, 100vw" preload={foto === 0} loading={foto === 0 ? undefined : "eager"} className="object-contain mix-blend-multiply p-6" />
          ) : (
            <ImageOff aria-hidden className="absolute inset-0 m-auto size-10 text-gris" />
          )}
          {p.ejemplo && <span className="absolute left-4 top-4 rounded-full bg-tinta px-3 py-1 text-sm font-semibold text-white">EJEMPLO</span>}
        </div>
        {p.imagenes.length > 1 && (
          <ul className="sin-barra flex gap-2 overflow-x-auto p-1">
            {p.imagenes.map((x, i) => (
              <li key={x.id}>
                <button type="button" onClick={() => setFoto(i)} aria-label={`Ver imagen ${i + 1} de ${p.imagenes.length}`} aria-current={i === foto} className={cx("relative block size-18 overflow-hidden rounded-2xl border-2 bg-suave", i === foto ? "border-tinta" : "border-transparent")}>
                  <Image src={urlArchivo("productos", x.ruta)} alt="" fill sizes="72px" className="object-contain mix-blend-multiply p-1" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <div>
          {p.marca && <p className="text-[15px] text-gris">{p.marca}</p>}
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-bold tracking-tight lg:text-4xl">{p.nombre}</h1>
            {acciones}
          </div>
          <div className="mt-3" role="status"><Etiqueta tono={EXISTENCIA[variante.existencia].tono}>{EXISTENCIA[variante.existencia].texto}</Etiqueta></div>
        </div>

        {p.variantes.length > 1 && (
          <fieldset>
            <legend className="mb-2 font-semibold">Opción: <span className="font-normal">{variante.nombre}</span></legend>
            <div className="flex flex-wrap gap-2">
              {p.variantes.map((v) => (
                <label key={v.id} className={cx("inline-flex min-h-11 cursor-pointer items-center rounded-full border px-5 text-[15px] font-medium has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-tinta", v.id === variante.id ? "border-tinta bg-tinta text-white" : "border-campo hover:bg-suave", v.existencia === "agotado" && "line-through")}>
                  <input type="radio" name="variante" value={v.id} checked={v.id === variante.id} onChange={() => elegir(v)} className="sr-only" />
                  {v.nombre}
                  {v.existencia === "agotado" && <span className="sr-only"> (agotado)</span>}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <Suspense fallback={<Precio variante={variante} cantidad={cantidad} setCantidad={setCantidad} />}>
          <PrecioCuenta mayor={mayor} variante={variante} cantidad={cantidad} setCantidad={setCantidad} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}

type PropsPrecio = { variante: Variante; cantidad: number; setCantidad: (n: number) => void };

function PrecioCuenta({ mayor, ...p }: PropsPrecio & { mayor: Promise<DatosMayor | null> }) {
  const datos = use(mayor);
  return <Precio {...p} mayor={datos?.porVariante[p.variante.id]} minimoPedido={datos?.minimoPedido} />;
}

function Precio({ variante: v, cantidad, setCantidad, mayor, minimoPedido }: PropsPrecio & { mayor?: PreciosMayor; minimoPedido?: number }) {
  const consulta = { detalle: v.detalle, vigente: v.vigente, cantidad, mayor };
  const { precio, regla } = precioUnitario(consulta);
  const ahorro = siguienteAhorro(consulta);

  return (
    <div className="space-y-5">
      <div>
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span data-testid="precio" className="font-titulo text-3xl font-extrabold tracking-tight lg:text-4xl">{dineroCorto(precio)}</span>
          {precio < v.detalle && <span className="text-gris"><span className="sr-only">Precio al detalle </span><s>{dineroCorto(v.detalle)}</s></span>}
          {regla === "oferta" && <Etiqueta tono="amarillo">Oferta</Etiqueta>}
          {regla === "escala" && <Etiqueta tono="exito">Precio al mayor</Etiqueta>}
          {regla === "especial" && <Etiqueta tono="exito">Tu precio especial</Etiqueta>}
        </p>
        <p className="mt-1 text-sm text-gris">Por unidad, ITBIS incluido</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Contador valor={cantidad} alCambiar={setCantidad} />
        <p role="status" className="text-[15px]">Total: <strong data-testid="total" className="font-titulo text-lg">{dineroCorto(precio * cantidad)}</strong></p>
      </div>
      <BotonAgregar varianteId={v.id} cantidad={cantidad} agotado={v.existencia === "agotado"} />

      {mayor && (
        <div className="space-y-3">
          {ahorro && (
            <Aviso tipo="exito">Agrega {ahorro.faltan} más y paga <strong>{dineroCorto(ahorro.precio)}</strong> c/u.</Aviso>
          )}
          {mayor.escalas.length > 0 && mayor.especial === null && (
            <table className="w-full text-left text-[15px]">
              <caption className="mb-2 text-left font-semibold">Precios al por mayor</caption>
              <thead className="text-sm text-gris"><tr><th scope="col" className="px-3 py-2 font-medium">Unidades</th><th scope="col" className="px-3 py-2 text-right font-medium">Precio c/u</th></tr></thead>
              <tbody>
                {mayor.escalas.map((e) => {
                  const activa = regla === "escala" && cantidad >= e.desde && cantidad <= (e.hasta ?? Infinity);
                  return (
                    <tr key={e.desde} aria-current={activa || undefined} className={cx("border-t border-borde", activa && "bg-amarillo font-semibold")}>
                      <td className="px-3 py-3">{e.hasta ? `${e.desde} a ${e.hasta}` : `${e.desde} o más`}</td>
                      <td className="px-3 py-3 text-right">{dineroCorto(Math.min(e.precio, v.vigente))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="text-sm text-gris">
            {mayor.minimo > 1 && `Mínimo al por mayor: ${mayor.minimo} unidades, combinando opciones. `}
            {mayor.porCaja && `Se vende por caja de ${mayor.porCaja}. `}
            {!!minimoPedido && `Pedido mínimo al por mayor: ${dineroCorto(minimoPedido)}.`}
          </p>
        </div>
      )}
    </div>
  );
}
