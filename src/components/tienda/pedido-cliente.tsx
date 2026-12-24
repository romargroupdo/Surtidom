"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Check, Copy, LoaderCircle, RotateCcw, Upload } from "lucide-react";
import { cancelarPedido, confirmarComprobante, prepararComprobante, volverAPedir } from "@/acciones/pedido";
import { Aviso, Boton } from "@/components/ui/basicos";

type Pedido = { numero: string; clave?: string };

export function SubirComprobante({ numero, clave, otro }: Pedido & { otro: boolean }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();
  const [archivo, setArchivo] = useState<File>();
  const campo = useRef<HTMLInputElement>(null);

  const subir = () => iniciar(async () => {
    if (!archivo) return setError("Elige la foto o el PDF del comprobante.");
    setError(undefined);
    try {
      const permiso = await prepararComprobante(numero, clave, archivo.type, archivo.size);
      if ("mensaje" in permiso) return setError(permiso.mensaje);
      const r = await fetch(permiso.url, { method: "PUT", headers: { "content-type": archivo.type }, body: archivo });
      if (!r.ok) return setError("El archivo no llegó completo. Prueba otra vez.");
      const { mensaje } = await confirmarComprobante(numero, clave, permiso.ruta);
      if (mensaje) return setError(mensaje);
      setArchivo(undefined);
      if (campo.current) campo.current.value = "";
    } catch {
      setError("No pudimos subirlo. Revisa tu internet y prueba otra vez.");
    }
  });
  return (
    <div className="space-y-3">
      {error && <Aviso tipo="error">{error}</Aviso>}
      <label className="block">
        <span className="mb-1.5 block text-[15px] font-medium">{otro ? "Subir otro comprobante" : "Comprobante de la transferencia"}</span>
        <input ref={campo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={pendiente} onChange={(e) => { setArchivo(e.target.files?.[0]); setError(undefined); }} className="block w-full rounded-2xl border border-campo p-2 text-base file:mr-3 file:min-h-10 file:rounded-full file:border-0 file:bg-suave file:px-4 file:font-semibold" />
      </label>
      <p className="text-sm text-gris">Foto o PDF de hasta 10 MB. Solo nosotros lo vemos.</p>
      <Boton onClick={subir} disabled={pendiente} className="w-full">{pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Upload aria-hidden className="size-5" />}{pendiente ? "Subiendo" : "Enviar comprobante"}</Boton>
    </div>
  );
}

export function CancelarPedido({ numero, clave }: Pedido) {
  const [seguro, setSeguro] = useState(false);
  const [error, setError] = useState<string>();
  const [pendiente, iniciar] = useTransition();
  if (!seguro) return <button type="button" onClick={() => setSeguro(true)} className="min-h-11 text-[15px] font-medium text-error underline underline-offset-4">Cancelar pedido</button>;
  return (
    <div role="group" aria-label="Cancelar pedido" className="space-y-3 rounded-tarjeta border border-borde p-5">
      <p className="font-semibold">¿Cancelar el pedido {numero}?</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Boton variante="negro" disabled={pendiente} onClick={() => iniciar(async () => setError((await cancelarPedido(numero, clave)).mensaje))}>Sí, cancelar</Boton>
        <Boton variante="borde" disabled={pendiente} onClick={() => setSeguro(false)}>No, conservarlo</Boton>
      </div>
    </div>
  );
}

export function CopiarEnlace({ enlace }: { enlace: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Boton variante="borde" onClick={() => navigator.clipboard.writeText(enlace).then(() => setCopiado(true), () => setCopiado(false))}>
      {copiado ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}<span role="status">{copiado ? "Enlace copiado" : "Copiar enlace"}</span>
    </Boton>
  );
}

export function VolverAPedir({ numero, clave }: Pedido) {
  const [r, setR] = useState<{ mensaje: string; agregados?: number }>();
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="space-y-3">
      <Boton variante="borde" className="w-full" disabled={pendiente} onClick={() => iniciar(async () => setR(await volverAPedir(numero, clave)))}>
        {pendiente ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <RotateCcw aria-hidden className="size-5" />} Volver a pedir
      </Boton>
      {r?.mensaje && <Aviso tipo={r.agregados ? "info" : "error"}>{r.mensaje} {Boolean(r.agregados) && <Link href="/carrito" className="font-semibold underline underline-offset-4">Ver carrito</Link>}</Aviso>}
    </div>
  );
}
