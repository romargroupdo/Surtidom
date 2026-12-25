"use client";

import { useActionState, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Aviso, Boton, cx } from "@/components/ui/basicos";
import type { EstadoForm } from "@/lib/validacion";

type Accion = (previo: EstadoForm, form: FormData) => Promise<EstadoForm>;
type Opcion = { valor: string; texto: string };
export type Campo = {
  nombre: string;
  etiqueta: string;
  ayuda?: string;
  tipo?: "text" | "email" | "tel" | "password";
  opciones?: Opcion[];
  valor?: string;
} & Pick<ComponentProps<"input">, "autoComplete" | "inputMode" | "maxLength" | "placeholder">;

const claseCampo = (error: boolean) =>
  cx("block h-12 w-full rounded-2xl border bg-white px-4 text-base placeholder:text-gris", error ? "border-error" : "border-campo");

/** Formulario con errores por campo, foco en el primer error y botón protegido contra doble toque. */
export function Formulario({
  accion, campos, boton, ocultos, unaVez, children,
}: { accion: Accion; campos: Campo[]; boton: string; ocultos?: Record<string, string>; /** Al terminar bien deja solo el mensaje. */ unaVez?: boolean; children?: ReactNode }) {
  const [estado, enviar, pendiente] = useActionState(accion, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.errores) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);

  if (unaVez && estado.ok) return <Aviso tipo="exito">{estado.mensaje}</Aviso>;
  return (
    <form ref={ref} action={enviar} noValidate className="space-y-5">
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      {Object.entries(ocultos ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {campos.map((c) => (
        <CampoForm key={c.nombre} campo={c} error={estado.errores?.[c.nombre]} valor={estado.valores?.[c.nombre] ?? c.valor ?? ""} />
      ))}
      {children}
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
        {pendiente ? "Un momento" : boton}
      </Boton>
    </form>
  );
}

export function CampoForm({ campo, error, valor }: { campo: Campo; error?: string; valor: string }) {
  const { nombre, etiqueta, ayuda, tipo = "text", opciones, valor: _inicial, ...resto } = campo;
  void _inicial;
  const [visible, setVisible] = useState(false);
  const id = `campo-${nombre}`;
  const comunes = {
    id,
    name: nombre,
    "aria-invalid": Boolean(error),
    "aria-describedby": cx(error && `${id}-error`, ayuda && `${id}-ayuda`) || undefined,
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-medium">{etiqueta}</label>
      {opciones ? (
        <select key={valor} {...comunes} defaultValue={valor} className={claseCampo(Boolean(error))}>
          <option value="">Elige una opción</option>
          {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
        </select>
      ) : (
        <div className="relative">
          <input
            {...comunes}
            {...resto}
            type={tipo === "password" && visible ? "text" : tipo}
            defaultValue={valor}
            className={cx(claseCampo(Boolean(error)), tipo === "password" && "pr-14")}
          />
          {tipo === "password" && (
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-2xl"
            >
              {visible ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
            </button>
          )}
        </div>
      )}
      {ayuda && <p id={`${id}-ayuda`} className="mt-1.5 text-sm text-gris">{ayuda}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-error">{error}</p>}
    </div>
  );
}
