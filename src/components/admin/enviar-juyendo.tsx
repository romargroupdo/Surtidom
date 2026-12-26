"use client";

import { useRef, useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { cancelarJuyendo, costoCancelar, cotizarJuyendo, crearEnvioJuyendo, type Costo } from "@/acciones/panel/juyendo";
import { Entrada } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import type { Resultado } from "@/lib/admin";
import { dinero } from "@/lib/formato";
import { MOTIVOS_CANCELAR } from "@/lib/opciones";

const SIN_RED = { mensaje: "No hubo conexión. Prueba otra vez." };
/** Primero muestra el costo; crear el envío, que descuenta saldo, es un segundo paso aparte. */
export function EnviarJuyendo({ pedido, documento, ubicacion, peso, declarado, pruebas }: { pedido: string; documento: string; ubicacion: string; peso: string; declarado: number; pruebas: boolean }) {
  const [estado, setEstado] = useState<Costo>({});
  const [pendiente, iniciar] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const costo = estado.costo;
  const hacer = (accion: (f: FormData) => Promise<Costo>) => iniciar(async () => {
    const f = form.current!, r = await accion(new FormData(f)).catch(() => SIN_RED as Costo);
    setEstado(r);
    if (r.campo) (f.elements.namedItem(r.campo) as HTMLElement | null)?.focus?.();
  });
  return (
    <form ref={form} noValidate className="space-y-4" onChange={() => setEstado({})} onSubmit={(e) => { e.preventDefault(); hacer(costo ? crearEnvioJuyendo : cotizarJuyendo); }}>
      <input type="hidden" name="pedido" value={pedido} />
      <Entrada name="documento" etiqueta="Cédula o pasaporte de quien recibe" defaultValue={documento} maxLength={25} autoComplete="off" ayuda="Juyendo la exige. No la guardamos aquí." />
      <Entrada name="ubicacion" etiqueta="Ubicación de la entrega" defaultValue={ubicacion} maxLength={2000} autoComplete="off" ayuda="Dos números, como 19.2221, -70.5296, o un enlace largo de Google Maps." />
      <div className="grid grid-cols-2 gap-3">
        <Entrada name="peso" etiqueta="Peso (kg)" inputMode="decimal" defaultValue={peso} /><Entrada name="largo" etiqueta="Largo (cm)" inputMode="decimal" />
        <Entrada name="ancho" etiqueta="Ancho (cm)" inputMode="decimal" /><Entrada name="alto" etiqueta="Alto (cm)" inputMode="decimal" />
      </div>
      <p className="text-sm text-gris">Mide el paquete ya cerrado: si pesa o mide más, Juyendo cobra la diferencia. Valor declarado: {dinero(declarado)}.</p>
      {costo && (
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-2xl bg-suave p-4 text-[15px]" role="status">
          {([["Flete", costo.flete], ["Seguro", costo.seguro], ["ITBIS", costo.itbis]] as const).map(([t, v]) => <div key={t} className="contents"><dt>{t}</dt><dd className="text-right">{dinero(v)}</dd></div>)}
          <dt className="font-bold">Total</dt><dd className="text-right font-bold">{dinero(costo.total)}</dd>
        </dl>
      )}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <BotonEnviar disabled={pendiente} variante={costo ? "principal" : "borde"} className="w-full">{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{costo ? (pruebas ? "Crear envío de prueba" : `Crear envío por ${dinero(costo.total)}`) : "Calcular costo"}</BotonEnviar>
      {costo && !pruebas && <p className="text-sm text-gris">Se descuenta de tu saldo en Juyendo y un mensajero irá a recogerlo.</p>}
    </form>
  );
}

export function CancelarJuyendo({ pedido }: { pedido: string }) {
  const [cargo, setCargo] = useState<Resultado>({});
  const [estado, setEstado] = useState<Resultado>({});
  const [pendiente, iniciar] = useTransition();
  return (
    <form noValidate className="space-y-3 border-t border-borde pt-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      iniciar(async () => { if (cargo.ok) setEstado(await cancelarJuyendo(f).catch(() => SIN_RED)); else setCargo(await costoCancelar(f).catch(() => SIN_RED)); });
    }}>
      <input type="hidden" name="pedido" value={pedido} />
      {cargo.mensaje && <Aviso tipo={cargo.ok ? "info" : "error"}>{cargo.mensaje}</Aviso>}
      {cargo.ok && <EntradaLista opciones={MOTIVOS_CANCELAR} name="motivo" etiqueta="Motivo" maxLength={255} />}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" variante={cargo.ok ? "negro" : "texto"} disabled={pendiente}>{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{cargo.ok ? "Sí, cancelar el envío" : "Cancelar envío en Juyendo"}</Boton>
        {cargo.ok && <Boton type="button" variante="borde" disabled={pendiente} onClick={() => { setCargo({}); setEstado({}); }}>No</Boton>}
      </div>
    </form>
  );
}
