"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Aviso, Boton, cx } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import type { Resultado } from "@/lib/admin";

/** Formulario del panel: conserva lo escrito si hay error, enfoca el campo y evita el doble toque. */
export function FormAccion({ accion, boton, children, variante = "principal", confirmar, limpiar, ocultos, className, ancho }: {
  accion: (form: FormData) => Promise<Resultado>; boton: ReactNode; children?: ReactNode; variante?: "principal" | "negro" | "borde" | "texto";
  /** Pregunta antes de hacerlo. */
  confirmar?: string; limpiar?: boolean; ocultos?: Record<string, string>; className?: string; ancho?: boolean;
}) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<Resultado>({});
  const [seguro, setSeguro] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const enviar = () => iniciar(async () => {
    const f = form.current!;
    let r: Resultado;
    try {
      r = await accion(new FormData(f));
    } catch (e) {
      // Las redirecciones de Next viajan como error: hay que dejarlas pasar.
      if (e && typeof e === "object" && "digest" in e) throw e;
      r = { mensaje: "No hubo conexión. Prueba otra vez." };
    }
    setEstado(r ?? {});
    setSeguro(false);
    if (r?.ok && limpiar) f.reset();
    if (r?.campo) (f.elements.namedItem(r.campo) as HTMLElement | null)?.focus?.();
  });
  return (
    <form ref={form} noValidate className={cx("space-y-4", className)} onSubmit={(e) => { e.preventDefault(); if (confirmar && !seguro) setSeguro(true); else enviar(); }}>
      {Object.entries(ocultos ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      {seguro ? (
        <div role="group" aria-label="Confirmar" className="space-y-3 rounded-2xl bg-suave p-4">
          <p className="font-medium">{confirmar}</p>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" variante="negro" disabled={pendiente} autoFocus>{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}Sí, continuar</Boton>
            <Boton type="button" variante="borde" disabled={pendiente} onClick={() => setSeguro(false)}>No</Boton>
          </div>
        </div>
      ) : (
        <BotonEnviar variante={variante} disabled={pendiente} className={ancho ? "w-full" : undefined}>
          {pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{boton}
        </BotonEnviar>
      )}
    </form>
  );
}
