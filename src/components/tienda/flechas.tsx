"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/components/ui/basicos";

/** Mueve de a un cuadro una lista horizontal. Con el dedo se desliza; con ratón hacen falta botones. Al final vuelve al inicio. */
export function Flechas({ lista, className }: { lista: string; className?: string }) {
  function mover(paso: 1 | -1) {
    const ul = document.getElementById(lista);
    const [a, b] = ul?.children ?? [];
    if (!ul || !a) return;
    const ancho = b ? b.getBoundingClientRect().left - a.getBoundingClientRect().left : ul.clientWidth;
    const fin = ul.scrollWidth - ul.clientWidth, x = ul.scrollLeft;
    ul.scrollTo({ left: paso > 0 ? (x >= fin - 4 ? 0 : x + ancho) : (x <= 4 ? fin : x - ancho) });
  }
  const boton = "grid size-11 place-items-center rounded-full bg-tinta text-white";
  return (
    <div className={cx("mt-3 justify-end gap-2", className)}>
      <button type="button" aria-label="Anterior" aria-controls={lista} onClick={() => mover(-1)} className={boton}><ChevronLeft aria-hidden className="size-5" /></button>
      <button type="button" aria-label="Siguiente" aria-controls={lista} onClick={() => mover(1)} className={boton}><ChevronRight aria-hidden className="size-5" /></button>
    </div>
  );
}
