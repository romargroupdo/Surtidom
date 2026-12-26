"use client";

import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { claseCampo, Marco, type Comun } from "@/components/admin/campos";
import { cx } from "@/components/ui/basicos";
import type { Opcion } from "@/lib/opciones";

export const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Campo de texto con lista: se elige una opción o se escribe otra cosa. Funciona con o sin `value`. */
export function EntradaLista<T extends Opcion = Opcion>({ etiqueta, ayuda, ocultarEtiqueta, className, opciones = [], buscar, alElegir, onChange, elegirConEnter, ...p }:
  Comun & ComponentProps<"input"> & { opciones?: T[]; /** Busca en el servidor mientras se escribe. */ buscar?: (texto: string) => Promise<T[]>; alElegir?: (o: T) => void; /** Enter toma la primera opción y nunca envía el formulario. */ elegirConEnter?: boolean }) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null), lista = useRef<HTMLUListElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [filtro, setFiltro] = useState("");
  const [activa, setActiva] = useState(-1);
  const [halladas, setHalladas] = useState<T[]>([]);

  useEffect(() => {
    if (!abierta || !buscar) return;
    let vigente = true;
    const t = setTimeout(() => buscar(filtro).then((r) => { if (vigente) { setHalladas(r); setActiva(-1); } }, () => {}), 250);
    return () => { vigente = false; clearTimeout(t); };
  }, [abierta, filtro, buscar]);

  // Al escribir un número la lista se cierra: taparía el campo siguiente sin ayudar.
  const numerico = p.inputMode === "numeric" || p.inputMode === "decimal";
  const f = llano(filtro.trim());
  const coinciden = buscar ? halladas : f ? opciones.filter((o) => llano(`${o.valor} ${o.texto ?? ""} ${o.detalle ?? ""}`).includes(f)) : opciones;
  // Si lo escrito ya es la única opción, la lista solo estorba.
  const ver = abierta && coinciden.length > 0 && !(!buscar && f && coinciden.length === 1 && llano(coinciden[0].valor) === f);
  useEffect(() => { if (ver) lista.current?.scrollIntoView({ block: "nearest" }); }, [ver]);
  useEffect(() => { if (ver && activa >= 0) lista.current?.children[activa]?.scrollIntoView({ block: "nearest" }); }, [ver, activa]);

  const abrir = () => { setFiltro(buscar ? campo.current!.value : ""); setActiva(-1); setAbierta(true); };
  const elegir = (o: T) => {
    // Como si se hubiera escrito: así avisa a React y a los formularios sin estado.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo.current, o.valor);
    campo.current!.dispatchEvent(new Event("input", { bubbles: true }));
    alElegir?.(o);
    setAbierta(false);
  };
  return (
    <Marco {...{ id, etiqueta, ayuda, ocultarEtiqueta, className }}>
      <div className="relative">
        <input {...p} ref={campo} id={id} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={ver} aria-controls={ver ? `${id}-l` : undefined} aria-activedescendant={ver && activa >= 0 ? `${id}-${activa}` : undefined}
          aria-describedby={ayuda ? `${id}-a` : undefined} className={cx(claseCampo, "pr-11")}
          onClick={() => { if (!ver) abrir(); }} onBlur={() => setAbierta(false)}
          onChange={(e) => { setFiltro(e.target.value); setActiva(-1); setAbierta(!numerico); onChange?.(e); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!ver) return abrir();
              const n = coinciden.length;
              setActiva(e.key === "ArrowDown" ? (activa + 1) % n : (activa <= 0 ? n : activa) - 1);
            } else if (elegirConEnter && e.key === "Enter") { e.preventDefault(); if (ver) elegir(coinciden[Math.max(activa, 0)]); }
            else if (ver && e.key === "Enter" && activa >= 0) { e.preventDefault(); elegir(coinciden[activa]); }
            else if (ver && e.key === "Escape") { e.preventDefault(); setAbierta(false); }
          }} />
        {(buscar || opciones.length > 0) && <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-3.5 size-5 text-gris" />}
        {ver && (
          <ul ref={lista} id={`${id}-l`} role="listbox" aria-label="Opciones" onMouseDown={(e) => e.preventDefault()}
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 scroll-mb-24 overflow-y-auto rounded-2xl border border-campo bg-white p-1 shadow-lg">
            {coinciden.map((o, i) => (
              <li key={o.valor} id={`${id}-${i}`} role="option" aria-selected={i === activa} onClick={() => elegir(o)}
                className={cx("flex min-h-11 cursor-pointer flex-col justify-center rounded-xl px-3 py-2 text-base hover:bg-suave", i === activa && "bg-suave outline-2 -outline-offset-2 outline-tinta")}>
                <span className="break-words">{o.texto ?? o.valor}</span>{o.detalle && <span className="break-words text-sm text-gris">{o.detalle}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Marco>
  );
}
