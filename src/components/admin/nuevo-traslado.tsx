"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { buscarArticulos, crearTraslado } from "@/acciones/panel/inventario";
import { Entrada, Selector } from "@/components/admin/campos";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";

type Articulo = Awaited<ReturnType<typeof buscarArticulos>>[number];
export function NuevoTraslado({ almacenes, origenes }: { almacenes: { id: string; name: string }[]; origenes: string[] }) {
  const [desde, setDesde] = useState(origenes[0]);
  const [hacia, setHacia] = useState(almacenes.find((a) => a.id !== origenes[0])?.id ?? "");
  const [q, setQ] = useState("");
  const [halla, setHalla] = useState<Articulo[]>();
  const [lista, setLista] = useState<(Articulo & { cantidad: string })[]>([]);
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();
  const sinRed = () => setEstado({ mensaje: "No hubo conexión. Prueba otra vez." });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector etiqueta="Sale de" value={desde} onChange={(e) => { setDesde(e.target.value); if (e.target.value === hacia) setHacia(almacenes.find((a) => a.id !== e.target.value)?.id ?? ""); }}>{almacenes.filter((a) => origenes.includes(a.id)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Selector>
        <Selector etiqueta="Llega a" value={hacia} onChange={(e) => setHacia(e.target.value)}>{almacenes.filter((a) => a.id !== desde).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Selector>
      </div>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); iniciar(async () => { await buscarArticulos(q).then(setHalla, sinRed); }); }}>
        <Entrada etiqueta="Buscar artículo" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
        <BotonEnviar variante="borde" disabled={pendiente}>Buscar</BotonEnviar>
      </form>
      {halla && (halla.length ? (
        <ul className="divide-y divide-borde rounded-2xl border border-borde">
          {halla.map((a) => (
            <li key={a.id}><button type="button" disabled={lista.some((x) => x.id === a.id)} onClick={() => { setLista([...lista, { ...a, cantidad: "1" }]); setHalla(undefined); setQ(""); }} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-[15px] hover:bg-suave disabled:opacity-50"><span>Agregar {a.nombre}</span><span className="shrink-0 text-sm text-gris">{a.niveles[desde] ?? 0} disponibles</span></button></li>
          ))}
        </ul>
      ) : <p className="text-[15px] text-gris">No encontramos ese artículo.</p>)}
      {lista.map((a) => (
        <div key={a.id} className="flex items-end gap-2">
          <Entrada etiqueta={`${a.nombre} (${a.niveles[desde] ?? 0} disponibles)`} inputMode="numeric" value={a.cantidad} onChange={(e) => setLista(lista.map((x) => (x.id === a.id ? { ...x, cantidad: e.target.value } : x)))} className="flex-1" />
          <button type="button" aria-label={`Quitar ${a.nombre}`} onClick={() => setLista(lista.filter((x) => x.id !== a.id))} className="grid size-12 shrink-0 place-items-center rounded-full text-error hover:bg-suave"><Trash2 aria-hidden className="size-5" /></button>
        </div>
      ))}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <Boton disabled={pendiente || !lista.length} onClick={() => iniciar(async () => {
        await crearTraslado({ desde, hacia, articulos: lista.map((a) => ({ id: a.id, cantidad: a.cantidad })) }).then((r) => { setEstado(r); if (r.ok) setLista([]); }, sinRed);
      })}>{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}Crear traslado</Boton>
    </div>
  );
}
