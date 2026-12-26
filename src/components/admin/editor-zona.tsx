"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, X } from "lucide-react";
import { guardarZona } from "@/acciones/panel/ajustes";
import { Casilla, Columnas, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { DIAS, MONTOS, PESOS } from "@/lib/opciones";
import { METODO_ENVIO } from "@/lib/formato";

type AreaZona = { municipio: string; sector: string };
export type ZonaInicial = { id?: string; nombre: string; costo: string; min: string; max: string; metodo: string; gratisDesde: string; alRecibir: boolean; pesoIncluido: string; kiloExtra: string; almacen: string; activa: boolean; areas: AreaZona[] };
type Territorio = { codigo: string; nombre: string; municipios: { codigo: string; nombre: string; zona: string | null }[] }[];

export function EditorZona({ inicial, ejemplo: eraEjemplo, territorio, almacenes }: { inicial: ZonaInicial; ejemplo: boolean; territorio: Territorio; almacenes: { id: string; name: string }[] }) {
  const [z, setZ] = useState(inicial);
  const [ejemplo, setEjemplo] = useState(eraEjemplo);
  const [prov, setProv] = useState(""), [mun, setMun] = useState(""), [sector, setSector] = useState("");
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();
  const poner = (c: Partial<ZonaInicial>) => { setZ((x) => ({ ...x, ...c })); setEstado({}); };
  const campo = (k: "nombre" | "costo" | "min" | "max" | "gratisDesde" | "pesoIncluido" | "kiloExtra") => ({ value: z[k], onChange: (e: { target: { value: string } }) => poner({ [k]: e.target.value }) });
  const municipios = territorio.find((p) => p.codigo === prov)?.municipios ?? [];
  const nombre = new Map(territorio.flatMap((p) => p.municipios.map((m) => [m.codigo, `${m.nombre}${m.nombre === p.nombre ? "" : `, ${p.nombre}`}`])));
  const tiene = (m: string, s: string) => z.areas.some((a) => a.municipio === m && a.sector.toLowerCase() === s.toLowerCase());
  const agregar = () => {
    const nuevas = mun ? [{ municipio: mun, sector: sector.trim() }] : municipios.filter((m) => !m.zona).map((m) => ({ municipio: m.codigo, sector: "" }));
    poner({ areas: [...z.areas, ...nuevas.filter((a) => !tiene(a.municipio, a.sector))] });
    setSector(""); setMun("");
  };
  const guardar = () => iniciar(async () => {
    try { setEstado((await guardarZona(z, ejemplo)) ?? {}); } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e;
      setEstado({ mensaje: "No hubo conexión. Prueba otra vez." });
    }
  });
  return (
    <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      <Columnas ancho>
      <Seccion titulo="Tarifa">
        <EntradaLista opciones={territorio.map((t) => ({ valor: t.nombre }))} etiqueta="Nombre de la zona" maxLength={80} {...campo("nombre")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <EntradaLista opciones={MONTOS(100, 150, 200, 250, 300, 350, 400, 500)} etiqueta="Costo de envío (RD$)" inputMode="decimal" {...campo("costo")} />
          <Selector etiqueta="Método" value={z.metodo} onChange={(e) => poner({ metodo: e.target.value })}>{Object.entries(METODO_ENVIO).filter(([k]) => k !== "juyendo").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selector>
          <EntradaLista opciones={DIAS} etiqueta="Días mínimos" inputMode="numeric" {...campo("min")} ayuda="0 es el mismo día." /><EntradaLista opciones={DIAS} etiqueta="Días máximos" inputMode="numeric" {...campo("max")} />
          <EntradaLista opciones={MONTOS(1000, 2000, 3000, 5000, 10000)} etiqueta="Envío gratis desde (opcional)" inputMode="decimal" {...campo("gratisDesde")} />
          <Selector etiqueta="Almacén preferido" value={z.almacen} onChange={(e) => poner({ almacen: e.target.value })}><option value="">El principal</option>{almacenes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Selector>
          <EntradaLista opciones={PESOS} etiqueta="Peso incluido en gramos (opcional)" inputMode="numeric" {...campo("pesoIncluido")} /><EntradaLista opciones={MONTOS(25, 50, 75, 100)} etiqueta="Cada kilo extra (RD$)" inputMode="decimal" {...campo("kiloExtra")} ayuda="Se cobra aunque el envío sea gratis." />
        </div>
        <Casilla etiqueta="Acepta pago al recibir" checked={z.alRecibir} onChange={(e) => poner({ alRecibir: e.target.checked })} />
        <Casilla etiqueta="Zona activa" checked={z.activa} onChange={(e) => poner({ activa: e.target.checked })} />
        {eraEjemplo && <Casilla etiqueta="Sigue siendo EJEMPLO. Quita la marca cuando la tarifa sea real; si no, se borra con los demás ejemplos." checked={ejemplo} onChange={(e) => setEjemplo(e.target.checked)} />}
      </Seccion>
      <Seccion titulo="Municipios y sectores">
        <div className="grid gap-4 sm:grid-cols-2">
          <Selector etiqueta="Provincia" value={prov} onChange={(e) => { setProv(e.target.value); setMun(""); }}><option value="">Elige la provincia</option>{territorio.map((p) => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}</Selector>
          <Selector etiqueta="Municipio" value={mun} disabled={!prov} onChange={(e) => setMun(e.target.value)}><option value="">Toda la provincia, lo que esté libre</option>{municipios.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}{m.zona && ` (en ${m.zona})`}</option>)}</Selector>
        </div>
        {mun && <Entrada etiqueta="Sector (opcional)" value={sector} maxLength={80} onChange={(e) => setSector(e.target.value)} ayuda="Escríbelo si solo ese sector tiene esta tarifa." />}
        <Boton type="button" variante="borde" disabled={!prov} onClick={agregar}>Agregar a la zona</Boton>
        <ul className="flex flex-wrap gap-2" aria-label="Lugares de la zona">
          {z.areas.map((a) => {
            const t = `${a.sector ? `${a.sector}, ` : ""}${nombre.get(a.municipio) ?? a.municipio}`;
            return <li key={`${a.municipio}-${a.sector}`} className="inline-flex items-center rounded-full bg-suave pl-4 text-[15px]">{t}<button type="button" aria-label={`Quitar ${t}`} onClick={() => poner({ areas: z.areas.filter((x) => x !== a) })} className="grid size-11 place-items-center rounded-full hover:bg-borde"><X aria-hidden className="size-4" /></button></li>;
          })}
        </ul>
      </Seccion>
      </Columnas>
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <BotonEnviar disabled={pendiente} className="w-full sm:w-auto">{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{z.id ? "Guardar zona" : "Crear zona"}</BotonEnviar>
    </form>
  );
}
