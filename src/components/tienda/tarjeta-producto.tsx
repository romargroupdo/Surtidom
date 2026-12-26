import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ImageOff } from "lucide-react";
import { BotonMas } from "@/components/tienda/agregar";
import { Corazon } from "@/components/tienda/corazon";
import { cx, Esqueleto, TituloSeccion } from "@/components/ui/basicos";
import { mayorDesde, misFavoritos, type TarjetaProducto as Datos } from "@/lib/catalogo";
import { dinero } from "@/lib/formato";
import { urlArchivo } from "@/lib/sitio";

const MEDIDAS = "(min-width: 1280px) 230px, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw";

export function TarjetaProducto({ p, grupo, prioridad }: { p: Datos; grupo: string; prioridad?: boolean }) {
  const oferta = p.vigente < p.detalle;
  const agotado = p.existencia === "agotado";
  const etiqueta = agotado ? "Agotado" : oferta ? `-${Math.round((1 - p.vigente / p.detalle) * 100)}%` : p.nuevo ? "Nuevo" : null;
  const [moneda, monto] = dinero(p.vigente).split("\u00a0");
  return (
    <article className="group relative flex h-full flex-col rounded-tarjeta border border-borde bg-white p-1.5">
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-suave">
        {p.imagen ? (
          <Image
            src={urlArchivo("productos", p.imagen)}
            alt={p.alt}
            fill
            sizes={MEDIDAS}
            loading={prioridad ? "eager" : "lazy"}
            className={cx("object-contain p-3 mix-blend-multiply transition-transform duration-200 group-hover:scale-[1.03]", agotado && "opacity-50")}
          />
        ) : (
          <ImageOff aria-hidden className="absolute inset-0 m-auto size-8 text-gris" />
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1 text-sm font-semibold">
          {etiqueta && <span className={cx("rounded-full px-2.5 py-0.5", oferta && !agotado ? "bg-amarillo text-tinta" : "bg-tinta text-white")}>{etiqueta}</span>}
        </div>
        {p.ejemplo && <span className="absolute bottom-2 left-2 rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold">EJEMPLO</span>}
      </div>
      <div className="flex flex-1 flex-col px-2 pt-3">
        {p.marca && <p className="truncate text-sm text-gris">{p.marca}</p>}
        <h3 className="mt-0.5 line-clamp-2 text-wrap font-sans text-[15px] font-semibold leading-snug">
          <Link href={`/producto/${p.slug}`} className="after:absolute after:inset-0 after:rounded-tarjeta focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-tinta">
            {p.nombre}
          </Link>
        </h3>
        <div className="mt-auto pb-2 pt-1 text-sm">
          {oferta && <p className="text-gris"><span className="sr-only">Antes </span><s>{dinero(p.detalle)}</s></p>}
          <Suspense fallback={null}><AlMayor id={p.id} vigente={p.vigente} grupo={grupo} /></Suspense>
        </div>
      </div>
      <div className="@container">
      <div className="flex items-center justify-between gap-1.5 rounded-full bg-suave pl-4 @[11rem]:pl-3">
        {/* En tarjetas estrechas "RD$" va arriba del monto: en una sola línea choca con el botón. */}
        <p className="whitespace-nowrap font-titulo text-[15px] font-bold leading-[1.15] @[11rem]:leading-normal">
          {p.variosPrecios && <span className="sr-only">Desde </span>}
          {moneda}<br className="@[11rem]:hidden" /><span className="hidden @[11rem]:inline">{"\u00a0"}</span>{monto}
        </p>
        <BotonMas id={p.id} slug={p.slug} nombre={p.nombre} agotado={agotado} />
      </div>
      </div>
      <div className="absolute right-1.5 top-1.5">
        <Suspense fallback={<Corazon id={p.id} nombre={p.nombre} activo={false} />}><CorazonSesion id={p.id} nombre={p.nombre} /></Suspense>
      </div>
    </article>
  );
}

async function CorazonSesion({ id, nombre }: { id: string; nombre: string }) {
  return <Corazon id={id} nombre={nombre} activo={(await misFavoritos()).has(id)} />;
}
async function AlMayor({ id, vigente, grupo }: { id: string; vigente: number; grupo: string }) {
  const desde = (await mayorDesde(grupo)).get(id);
  return desde !== undefined && desde < vigente ? <p className="font-semibold text-exito">Al mayor desde <span className="whitespace-nowrap">{dinero(desde)}</span></p> : null;
}

const grupoDe = (productos: Datos[]) => productos.map((p) => p.id).join(",");

export function Cuadricula({ productos }: { productos: Datos[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-5 xl:grid-cols-4">
      {productos.map((p, i) => <li key={p.id}><TarjetaProducto p={p} grupo={grupoDe(productos)} prioridad={i < 4} /></li>)}
    </ul>
  );
}
export function EsqueletoCuadricula() {
  return (
    <div role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-5 xl:grid-cols-4">
      <span className="sr-only">Cargando productos</span>
      {Array.from({ length: 8 }, (_, i) => <Esqueleto key={i} className="h-72 rounded-tarjeta" />)}
    </div>
  );
}

/** Fila deslizable en celular, cuadrícula de 5 en computadora. No aparece si no hay productos. */
export function FilaProductos({ titulo, href, productos }: { titulo: string; href?: string; productos: Datos[] }) {
  if (!productos.length) return null;
  return (
    <section className="space-y-4">
      <TituloSeccion href={href} enlace="Ver todos">{titulo}</TituloSeccion>
      <ul className="sin-barra -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 py-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible lg:px-0">
        {productos.map((p) => <li key={p.id} className="w-[46%] min-w-40 max-w-56 shrink-0 snap-start lg:w-auto lg:max-w-none"><TarjetaProducto p={p} grupo={grupoDe(productos)} /></li>)}
      </ul>
    </section>
  );
}
