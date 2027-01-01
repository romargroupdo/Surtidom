"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ChevronDown, LoaderCircle, Minus, Plus } from "lucide-react";
import { fijarMinimo, guardarInventario } from "@/acciones/panel/inventario";
import { Entrada, Lista, Selector } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { Aviso, Boton, cx, Etiqueta } from "@/components/ui/basicos";
import { claveCambio, conSigno, diferencia, type Cambio, type Modo } from "@/lib/inventario";
import { MOTIVOS_AJUSTE } from "@/lib/opciones";

export type Nivel = { on_hand: number; reserved: number; min: number };
type Fila = { id: string; nombre: string; sku: string; codigo: string | null; ejemplo: boolean; niveles: Record<string, Nivel> };
const VACIO: Nivel = { on_hand: 0, reserved: 0, min: 0 };
const MODOS: [Modo, string][] = [["conteo", "Contar"], ["entrada", "Llegó mercancía"]];
const pildora = (activa: boolean) => cx("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-medium", activa ? "bg-tinta text-white" : "bg-suave hover:bg-borde");

/** Lista para contar: se escribe cuántas hay en cada fila y todo se guarda con un solo botón. */
export function ListaInventario({ almacenes, filas }: { almacenes: { id: string; nombre: string; mueve: boolean }[]; filas: Fila[] }) {
  const [almacen, setAlmacen] = useState((almacenes.find((a) => a.mueve) ?? almacenes[0])?.id ?? "");
  const [modo, setModo] = useState<Modo>("conteo");
  const [cambios, setCambios] = useState<Record<string, Cambio>>({});
  const [fallos, setFallos] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState("Conteo físico");
  const [abierta, setAbierta] = useState("");
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();

  const lugar = almacenes.find((a) => a.id === almacen);
  const deAqui = (a: string, m?: Modo) => Object.values(cambios).filter((c) => c.almacen === a && (!m || c.modo === m));
  const porGuardar = deAqui(almacen, modo);
  const mal = porGuardar.some((c) => diferencia(c) === null);
  const hayCambios = Object.keys(cambios).length > 0;

  useEffect(() => {
    if (!hayCambios) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [hayCambios]);

  const sinClaves = <T,>(o: Record<string, T>, claves: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !claves.includes(k)));
  const escribir = (f: Fila, texto: string) => {
    const base = { almacen, modo, variante: f.id }, k = claveCambio(base);
    // Se compara con el total que había cuando empezó a escribir, no con uno más nuevo.
    const c: Cambio = { ...base, nombre: f.nombre, visto: cambios[k]?.visto ?? (f.niveles[almacen] ?? VACIO).on_hand, texto };
    setCambios(diferencia(c) === 0 ? sinClaves(cambios, [k]) : { ...cambios, [k]: c });
    setFallos(sinClaves(fallos, [k]));
    setEstado({});
  };
  const descartar = () => { const k = porGuardar.map(claveCambio); setCambios(sinClaves(cambios, k)); setFallos(sinClaves(fallos, k)); setEstado({}); };
  const guardar = () => iniciar(async () => {
    const enviados = porGuardar;
    try {
      const r = await guardarInventario({ almacen, modo, motivo, articulos: enviados.map((c) => ({ id: c.variante, visto: c.visto, cantidad: c.texto })) });
      setEstado(r);
      if (!r.ok && !r.fallos) return;
      const malos = r.fallos ?? {};
      setCambios((v) => sinClaves(v, enviados.filter((c) => !malos[c.variante]).map(claveCambio)));
      setFallos(Object.fromEntries(enviados.filter((c) => malos[c.variante]).map((c) => [claveCambio(c), malos[c.variante]])));
    } catch (e) {
      // Las redirecciones de Next viajan como error: hay que dejarlas pasar.
      if (e && typeof e === "object" && "digest" in e) throw e;
      setEstado({ mensaje: "Se cortó la conexión y no sabemos si se guardó. Mira el historial antes de repetirlo." });
    }
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Almacén" className="flex flex-wrap gap-2">
          {almacenes.map((a) => { const n = deAqui(a.id).length; return <button key={a.id} type="button" disabled={pendiente} aria-pressed={a.id === almacen} onClick={() => { setAlmacen(a.id); setEstado({}); }} className={pildora(a.id === almacen)}>{a.nombre}{n > 0 && ` (${n})`}</button>; })}
        </div>
        {lugar?.mueve && (
          <div role="group" aria-label="Qué vas a hacer" className="flex flex-wrap gap-2">
            {MODOS.map(([m, t]) => <button key={m} type="button" disabled={pendiente} aria-pressed={m === modo} onClick={() => { setModo(m); setEstado({}); }} className={pildora(m === modo)}>{t}</button>)}
          </div>
        )}
      </div>
      {filas.length > 0 && <p className="text-[15px] text-gris">{!lugar?.mueve ? "Solo puedes ver este almacén." : modo === "conteo" ? "Escribe cuántas hay en el almacén, incluidas las apartadas." : "Escribe cuántas llegaron. Se suman a las que ya hay."}</p>}

      {filas.length > 0 && (
        <Lista>
          {filas.map((f) => {
            const x = f.niveles[almacen] ?? VACIO, libre = x.on_hand - x.reserved, poco = x.min > 0 && libre <= x.min;
            const k = claveCambio({ almacen, modo, variante: f.id }), c = cambios[k], d = c ? diferencia(c) : 0;
            const texto = c?.texto ?? (modo === "conteo" ? String(x.on_hand) : ""), n = /^\d+$/.test(texto.trim()) ? Number(texto) : modo === "conteo" ? x.on_hand : 0;
            const boton = "grid size-11 shrink-0 place-items-center rounded-full hover:bg-borde disabled:opacity-40";
            return (
              <li key={f.id} className={cx("px-4 py-3 first:rounded-t-tarjeta last:rounded-b-tarjeta sm:px-5", c && "bg-amarillo/10")}>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <div className="min-w-0 flex-1 basis-52">
                    <h2 className="break-words font-bold">{f.nombre} {f.ejemplo && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</h2>
                    <p className="break-all text-sm text-gris">{f.sku}{f.codigo && ` · ${f.codigo}`}</p>
                    <p className="text-sm text-gris">{almacenes.filter((a) => a.id !== almacen).map((a) => { const o = f.niveles[a.id] ?? VACIO; return `${a.nombre}: ${o.on_hand - o.reserved}`; }).join(" · ")}</p>
                  </div>
                  <div className="w-28">
                    <p className={cx("font-titulo text-xl font-bold", poco && "text-error")}>{libre} <span className="font-sans text-sm font-normal text-gris">disponibles</span></p>
                    {x.reserved > 0 && <p className="text-sm text-gris">{x.reserved} apartadas</p>}
                    {poco && <p className="text-sm text-error">Por agotarse</p>}
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    {lugar?.mueve && (
                      <>
                        <span aria-hidden className={cx("w-12 text-right font-semibold", d === null || (d ?? 0) < 0 ? "text-error" : "text-exito")}>{c && d !== null && conSigno(d)}</span>
                        <div className="flex items-center rounded-full bg-suave">
                          <button type="button" aria-label={`Quitar una de ${f.nombre}`} disabled={pendiente || n <= 0} onClick={() => escribir(f, String(n - 1))} className={boton}><Minus aria-hidden className="size-5" /></button>
                          <input data-conteo type="text" inputMode="numeric" autoComplete="off" maxLength={7} value={texto} placeholder="0" disabled={pendiente}
                            aria-label={`${modo === "conteo" ? "Cuántas hay" : "Cuántas llegaron"} de ${f.nombre}`} aria-invalid={d === null || undefined}
                            onFocus={(e) => e.target.select()} onChange={(e) => escribir(f, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter") return;
                              // Enter pasa al artículo siguiente, para contar sin soltar el teclado.
                              e.preventDefault();
                              const campos = [...document.querySelectorAll<HTMLInputElement>("input[data-conteo]")];
                              campos[campos.indexOf(e.currentTarget) + 1]?.focus();
                            }}
                            className={cx("h-11 w-16 scroll-mb-44 rounded-xl border bg-white text-center text-base font-semibold", d === null ? "border-error" : "border-campo")} />
                          <button type="button" aria-label={`Agregar una de ${f.nombre}`} disabled={pendiente} onClick={() => escribir(f, String(n + 1))} className={boton}><Plus aria-hidden className="size-5" /></button>
                        </div>
                      </>
                    )}
                    <button type="button" aria-expanded={abierta === f.id} aria-label={`Más opciones de ${f.nombre}`} onClick={() => setAbierta(abierta === f.id ? "" : f.id)} className={boton}><ChevronDown aria-hidden className={cx("size-5 transition-transform", abierta === f.id && "rotate-180")} /></button>
                  </div>
                </div>
                {d === null && <p role="alert" className="mt-1 text-sm text-error">Escribe un número entero, sin puntos ni comas.</p>}
                {fallos[k] && <p role="alert" className="mt-1 text-sm text-error">{fallos[k]}</p>}
                {abierta === f.id && (
                  <div className="mt-3 flex flex-wrap items-end justify-between gap-4 border-t border-borde pt-3">
                    {lugar?.mueve && (
                      <FormAccion key={`${almacen}-${x.min}`} accion={fijarMinimo} boton="Guardar mínimo" variante="borde" ocultos={{ variante: f.id, almacen }} className="max-w-sm">
                        <Entrada name="minimo" etiqueta={`Avisar en ${lugar.nombre} cuando queden`} inputMode="numeric" defaultValue={x.min} ayuda="Usa 0 para no avisar." />
                      </FormAccion>
                    )}
                    <Link href={`/admin/inventario/historial?articulo=${f.id}`} className="inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">Ver historial</Link>
                  </div>
                )}
              </li>
            );
          })}
        </Lista>
      )}

      {(porGuardar.length > 0 || estado.mensaje) && (
        <div className="sticky bottom-3 z-10 space-y-3 rounded-tarjeta border border-borde bg-white p-3 shadow-lg sm:p-4">
          {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
          {porGuardar.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <p className="min-w-0 flex-1 pl-1 font-semibold">{porGuardar.length} {porGuardar.length === 1 ? "artículo" : "artículos"} por guardar<span className="block text-sm font-normal text-gris">{lugar?.nombre}</span></p>
              <Boton type="button" variante="texto" disabled={pendiente} onClick={descartar} className="px-3">Descartar</Boton>
              {/* En el celular, motivo y Guardar comparten la segunda línea para no tapar la lista. */}
              <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
                {modo === "conteo" && <Selector etiqueta="Motivo" ocultarEtiqueta value={motivo} disabled={pendiente} onChange={(e) => setMotivo(e.target.value)} className="flex-1 sm:w-60">{MOTIVOS_AJUSTE.map((m) => <option key={m.valor} value={m.valor}>{m.texto ?? m.valor}</option>)}</Selector>}
                <Boton type="button" disabled={pendiente || mal} onClick={guardar} className={modo === "entrada" ? "flex-1" : undefined}>{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}Guardar</Boton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
