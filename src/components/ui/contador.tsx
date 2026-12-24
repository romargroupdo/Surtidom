"use client";

import { useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";
import { MAX_CANTIDAD } from "@/lib/carrito-cookie";

export function Contador({ valor, alCambiar, etiqueta = "Cantidad", deshabilitado }: { valor: number; alCambiar: (n: number) => void; etiqueta?: string; deshabilitado?: boolean }) {
  const fijar = (n: number) => {
    const nuevo = Math.min(Math.max(Math.trunc(n) || 1, 1), MAX_CANTIDAD);
    if (nuevo !== valor) alCambiar(nuevo);
    return nuevo;
  };
  // Si escribió antes de que la página se activara, lo que ve es lo que vale.
  const campo = useRef<HTMLInputElement>(null);
  const alActivar = useRef(() => { if (campo.current) campo.current.value = String(fijar(Number(campo.current.value))); });
  useEffect(() => { alActivar.current(); }, []);
  const boton = "grid size-12 shrink-0 place-items-center rounded-full hover:bg-borde disabled:opacity-40";
  return (
    <div role="group" aria-label={etiqueta} className="flex w-fit items-center rounded-full bg-suave">
      <button type="button" onClick={() => fijar(valor - 1)} disabled={deshabilitado || valor <= 1} aria-label="Quitar uno" className={boton}><Minus aria-hidden className="size-5" /></button>
      <input
        key={valor}
        ref={campo}
        type="text"
        inputMode="numeric"
        maxLength={5}
        defaultValue={valor}
        disabled={deshabilitado}
        aria-label={etiqueta}
        onBlur={(e) => { e.target.value = String(fijar(Number(e.target.value))); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.value = String(fijar(Number(e.currentTarget.value))); }}
        className="h-12 w-14 bg-transparent text-center text-base font-semibold"
      />
      <button type="button" onClick={() => fijar(valor + 1)} disabled={deshabilitado || valor >= MAX_CANTIDAD} aria-label="Agregar uno" className={boton}><Plus aria-hidden className="size-5" /></button>
    </div>
  );
}
