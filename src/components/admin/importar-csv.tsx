"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { importarCsv, revisarCsv, type VistaRevision } from "@/acciones/panel/productos";
import { claseArchivo } from "@/components/admin/subir-foto";
import { Aviso, Boton } from "@/components/ui/basicos";

export function ImportarCsv() {
  const [texto, setTexto] = useState("");
  const [vista, setVista] = useState<VistaRevision>();
  const [fin, setFin] = useState<{ guardados: number; errores: string[] }>();
  const [error, setError] = useState<string>();
  const [pendiente, iniciar] = useTransition();
  const sinRed = () => setError("No hubo conexión. Prueba otra vez.");
  const elegir = (archivo?: File) => iniciar(async () => {
    setVista(undefined); setFin(undefined); setError(undefined);
    if (!archivo) return;
    // Excel en español suele guardar en Windows-1252: si no es UTF-8 válido, se lee así.
    const bytes = await archivo.arrayBuffer();
    let t: string;
    try { t = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { t = new TextDecoder("windows-1252").decode(bytes); }
    if (t.length > 900_000) return setError("El archivo es demasiado grande. Divídelo en partes.");
    setTexto(t);
    await revisarCsv(t).then(setVista, sinRed);
  });
  const importar = () => iniciar(async () => { await importarCsv(texto).then((r) => { setFin(r); setVista(undefined); }, sinRed); });
  const nuevos = vista?.productos.filter((p) => p.nuevo).length ?? 0;
  return (
    <div className="space-y-4">
      <label className="block"><span className="mb-1.5 block text-[15px] font-medium">Archivo CSV</span><input type="file" accept=".csv,text/csv" disabled={pendiente} onChange={(e) => elegir(e.target.files?.[0])} className={claseArchivo} /></label>
      {pendiente && <p role="status" className="flex items-center gap-2"><LoaderCircle aria-hidden className="size-5 animate-spin" /> Trabajando</p>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {vista && vista.errores.length > 0 && (
        <Aviso tipo="error"><p className="font-semibold">Corrige esto y vuelve a elegir el archivo. No se guardó nada.</p><ul className="mt-2 space-y-1">{vista.errores.slice(0, 30).map((e, i) => <li key={i}>Línea {e.linea}: {e.mensaje}</li>)}</ul>{vista.errores.length > 30 && <p>Y {vista.errores.length - 30} más.</p>}</Aviso>
      )}
      {vista && !vista.errores.length && (
        <div className="space-y-4">
          <Aviso>{nuevos} {nuevos === 1 ? "producto nuevo" : "productos nuevos"} y {vista.productos.length - nuevos} por actualizar.</Aviso>
          <ul className="max-h-80 divide-y divide-borde overflow-y-auto rounded-2xl border border-borde">{vista.productos.map((p) => <li key={p.nombre} className="flex justify-between gap-3 px-4 py-3 text-[15px]"><span>{p.nombre}</span><span className="shrink-0 text-gris">{p.nuevo ? "Nuevo" : "Actualiza"}, {p.variantes} {p.variantes === 1 ? "variante" : "variantes"}</span></li>)}</ul>
          <Boton onClick={importar} disabled={pendiente}>Importar {vista.productos.length} {vista.productos.length === 1 ? "producto" : "productos"}</Boton>
        </div>
      )}
      {fin && <Aviso tipo={fin.errores.length ? "error" : "exito"}><p>Se guardaron {fin.guardados} productos.</p>{fin.errores.length > 0 && <ul className="mt-2">{fin.errores.map((e) => <li key={e}>{e}</li>)}</ul>}</Aviso>}
    </div>
  );
}
