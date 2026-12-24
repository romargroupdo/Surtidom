"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { Boton, cx } from "@/components/ui/basicos";

const nada = () => () => {};
/** false hasta que la página responde a los toques. */
export const useActiva = () => useSyncExternalStore(nada, () => true, () => false);
/**
 * Botón de envío para formularios que se procesan en el navegador. Hasta que la página se activa no envía:
 * si lo hiciera, el navegador pondría lo escrito en la dirección y nadie respondería.
 */
export function BotonEnviar({ disabled, className, ...p }: Omit<ComponentProps<typeof Boton>, "type">) {
  const activa = useActiva();
  return <Boton type="submit" disabled={disabled || !activa} className={cx(className, !activa && !disabled && "disabled:opacity-100")} {...p} />;
}
