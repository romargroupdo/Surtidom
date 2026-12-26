"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ShoppingBag, X } from "lucide-react";
import { EVENTO_AGREGADO } from "@/components/tienda/agregar";

const enComputadora = () => window.matchMedia("(min-width: 1024px)").matches;

/** Botón del encabezado y panel lateral en computadora. */
export function CarritoLateral({ contador, children }: { contador: ReactNode; children: ReactNode }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    const abrir = () => { if (enComputadora()) setAbierto(true); };
    window.addEventListener(EVENTO_AGREGADO, abrir);
    return () => window.removeEventListener(EVENTO_AGREGADO, abrir);
  }, []);
  useEffect(() => {
    if (abierto && !dialogo.current?.open) dialogo.current?.showModal();
    if (!abierto) dialogo.current?.close();
  }, [abierto]);

  return (
    <>
      <Suspense fallback={null}><AlNavegar hacer={setAbierto} /></Suspense>
      <button type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-tinta px-5 text-[15px] font-semibold text-white hover:bg-[#2b281d]">
        <ShoppingBag aria-hidden className="size-5" /> Carrito {contador}
      </button>
      <dialog
        ref={dialogo}
        aria-labelledby="titulo-carrito-lateral"
        onClose={() => setAbierto(false)}
        onClick={(e) => { if (e.target === e.currentTarget) setAbierto(false); }}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-white p-0 backdrop:bg-tinta/40"
      >
        {abierto && (
          <div className="flex min-h-full flex-col p-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="titulo-carrito-lateral" className="text-xl font-bold">Carrito</h2>
              <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="grid size-11 place-items-center rounded-full bg-suave hover:bg-borde"><X aria-hidden className="size-5" /></button>
            </div>
            {children}
          </div>
        )}
      </dialog>
    </>
  );
}

/** Cierra el panel al cambiar de página. Aparte y en Suspense para no frenar el encabezado. */
function AlNavegar({ hacer }: { hacer: (abierto: boolean) => void }) {
  const ruta = usePathname();
  useEffect(() => { hacer(false); }, [ruta, hacer]);
  return null;
}

/** En celular: confirmación breve sobre la barra inferior. */
export function AvisoAgregado() {
  const [visible, setVisible] = useState(0);
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    const mostrar = () => {
      setVisible(Date.now());
      clearTimeout(reloj);
      reloj = setTimeout(() => setVisible(0), 5000);
    };
    window.addEventListener(EVENTO_AGREGADO, mostrar);
    return () => {
      window.removeEventListener(EVENTO_AGREGADO, mostrar);
      clearTimeout(reloj);
    };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+max(0.875rem,env(safe-area-inset-bottom)))] z-40 lg:hidden">
      {visible > 0 && (
        <p className="sobre-negro pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-full bg-tinta py-1.5 pl-5 pr-2 text-[15px] text-white">
          <CheckCircle2 aria-hidden className="size-5 shrink-0 text-amarillo" />
          <span className="flex-1">Agregado al carrito</span>
          <Link href="/carrito" onClick={() => setVisible(0)} className="inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-amarillo">Ver carrito</Link>
        </p>
      )}
    </div>
  );
}
