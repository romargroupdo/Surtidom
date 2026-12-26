"use client";

import Image from "next/image";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { ImageOff, Trash2 } from "lucide-react";
import { cambiar } from "@/acciones/carrito";
import { Contador } from "@/components/ui/contador";
import { cx } from "@/components/ui/basicos";
import type { LineaCarrito as Linea } from "@/lib/carrito";
import { dineroCorto } from "@/lib/formato";
import { urlArchivo } from "@/lib/sitio";

export function LineaCarrito({ linea: l }: { linea: Linea }) {
  const [pendiente, iniciar] = useTransition();
  const [cantidad, setCantidad] = useOptimistic(l.cantidad);
  const poner = (n: number) => iniciar(async () => {
    setCantidad(n);
    await cambiar(l.id, n);
  });
  const nombre = l.variante === "Única" ? l.nombre : `${l.nombre}, ${l.variante}`;
  return (
    <li className={cx("flex gap-3 py-4 transition-opacity", pendiente && "opacity-60")} aria-busy={pendiente}>
      <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-suave">
        {l.imagen ? <Image src={urlArchivo("productos", l.imagen)} alt="" fill sizes="80px" className="object-contain mix-blend-multiply p-1.5" /> : <ImageOff aria-hidden className="absolute inset-0 m-auto size-6 text-gris" />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <Link href={`/producto/${l.slug}`} className="font-semibold leading-snug hover:underline">{l.nombre}</Link>
            {l.variante !== "Única" && <p className="text-sm text-gris">{l.variante}</p>}
            <p className="text-sm">
              {dineroCorto(l.precio)} c/u
              {l.precio < l.detalle && <> <s className="text-gris"><span className="sr-only">antes </span>{dineroCorto(l.detalle)}</s></>}
              {(l.regla === "escala" || l.regla === "especial") && <span className="font-semibold text-exito"> Al por mayor</span>}
            </p>
          </div>
          <button type="button" disabled={pendiente} onClick={() => poner(0)} aria-label={`Quitar ${nombre}`} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-suave">
            <Trash2 aria-hidden className="size-5" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Contador valor={cantidad} alCambiar={poner} etiqueta={`Cantidad de ${nombre}`} deshabilitado={pendiente} />
          <p className="font-titulo font-bold">{dineroCorto(l.total)}</p>
        </div>
        {l.maximo !== null && (
          <div role="alert" className="text-sm font-medium text-error">
            {l.maximo > 0 ? <>Solo podemos venderte {l.maximo}. <button type="button" disabled={pendiente} onClick={() => poner(l.maximo!)} className="min-h-11 underline underline-offset-4">Poner {l.maximo}</button></> : "Agotado. Quítalo para continuar."}
          </div>
        )}
        {l.ahorro && l.maximo === null && <p className="text-sm font-medium text-exito">Agrega {l.ahorro.faltan} más y paga {dineroCorto(l.ahorro.precio)} c/u.</p>}
      </div>
    </li>
  );
}

export function QuitarRetirados({ ids }: { ids: string[] }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <button type="button" disabled={pendiente} className="min-h-11 font-semibold underline underline-offset-4" onClick={() => iniciar(async () => { for (const id of ids) await cambiar(id, 0); })}>
      {ids.length === 1 ? "Quitarlo" : "Quitarlos"}
    </button>
  );
}
