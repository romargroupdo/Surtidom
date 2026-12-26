"use client";

import { useActionState, useEffect, useRef } from "react";
import { guardarDireccion } from "@/acciones/direcciones";
import { CamposDireccion, type ValoresDireccion } from "@/components/tienda/campos-direccion";
import { Aviso, Boton } from "@/components/ui/basicos";
import { CampoForm } from "@/components/ui/formulario";
import type { Cobertura } from "@/lib/catalogo";

type Inicial = ValoresDireccion & { id?: string; etiqueta?: string; telefono?: string; principal?: boolean };

export function FormularioDireccion({ cobertura, juyendo, inicial }: { cobertura: Cobertura; juyendo: boolean; inicial: Inicial }) {
  const [estado, enviar, pendiente] = useActionState(guardarDireccion, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.errores) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);
  const v = { ...inicial, ...estado.valores };
  return (
    // La clave vuelve a montar los campos con lo que escribió la persona después de un error.
    <form ref={ref} action={enviar} noValidate className="space-y-5" key={JSON.stringify(estado.valores ?? {})}>
      {estado.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      <CampoForm campo={{ nombre: "etiqueta", etiqueta: "Nombre de la dirección", maxLength: 40, ayuda: "Por ejemplo: Casa, Trabajo." }} error={estado.errores?.etiqueta} valor={v.etiqueta ?? "Casa"} />
      <CamposDireccion juyendo={juyendo} cobertura={cobertura} inicial={v} errores={estado.errores} />
      <CampoForm campo={{ nombre: "telefono", etiqueta: "Teléfono de contacto", tipo: "tel", autoComplete: "tel-national" }} error={estado.errores?.telefono} valor={v.telefono ?? ""} />
      {!inicial.principal && (
        <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" name="principal" className="size-5 accent-tinta" /> Usar como dirección principal</label>
      )}
      <Boton type="submit" disabled={pendiente} className="w-full">{pendiente ? "Un momento" : "Guardar dirección"}</Boton>
    </form>
  );
}
