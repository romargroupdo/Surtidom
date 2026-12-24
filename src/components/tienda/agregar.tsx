"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LoaderCircle, Plus, ShoppingBag } from "lucide-react";
import { agregar, agregarProducto, type Resultado } from "@/acciones/carrito";
import { Aviso, Boton } from "@/components/ui/basicos";

export const EVENTO_AGREGADO = "surtidom:agregado";
const avisar = () => window.dispatchEvent(new Event(EVENTO_AGREGADO));
const ERRORES: Partial<Record<Resultado, string>> = {
  lleno: "Tu carrito llegó al máximo de 50 artículos distintos.",
  no_disponible: "Este artículo ya no está disponible.",
  error: "No pudimos agregarlo. Prueba otra vez.",
};

export function BotonAgregar({ varianteId, cantidad, agotado }: { varianteId: string; cantidad: number; agotado: boolean }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="space-y-3">
      <Boton
        className="w-full"
        disabled={agotado || pendiente}
        onClick={() => iniciar(async () => {
          const r = await agregar(varianteId, cantidad);
          setError(ERRORES[r]);
          if (r === "ok") avisar();
        })}
      >
        {pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <ShoppingBag aria-hidden className="size-5" />}
        {agotado ? "Agotado" : "Agregar al carrito"}
      </Boton>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

/** "+" de las tarjetas. Si hay opciones que elegir, abre el producto. */
export function BotonMas({ id, slug, nombre, agotado }: { id: string; slug: string; nombre: string; agotado: boolean }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <button
        type="button"
        disabled={agotado || pendiente}
        aria-label={`Agregar ${nombre} al carrito`}
        onClick={() => iniciar(async () => {
          const r = await agregarProducto(id);
          setError(ERRORES[r]);
          if (r === "ok") avisar();
          if (r === "elegir") router.push(`/producto/${slug}`);
        })}
        className="sobre-negro relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-tinta text-amarillo hover:bg-[#2b281d] disabled:opacity-40"
      >
        {pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Plus aria-hidden className="size-5" />}
      </button>
      {error && <span role="alert" className="absolute inset-x-1.5 bottom-14 z-10 rounded-2xl bg-error p-2 text-center text-sm font-medium text-white">{error}</span>}
    </>
  );
}
