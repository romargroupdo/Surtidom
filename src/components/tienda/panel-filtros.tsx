"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Boton, cx } from "@/components/ui/basicos";
import { leerFiltros, ORDENES, rutaConFiltros, type Filtros } from "@/lib/filtros";

const campo = "h-12 w-full rounded-2xl border border-campo bg-white px-4 text-base placeholder:text-gris";

export function PanelFiltros({ ruta, filtros: f, marcas }: { ruta: string; filtros: Filtros; marcas: { name: string; slug: string }[] }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const activos = f.marcas.length + Number(f.min !== null || f.max !== null) + Number(f.disponibles);

  function aplicar() {
    const datos = new FormData(ref.current!);
    const nuevo = leerFiltros({ ...Object.fromEntries(datos) as Record<string, string>, marca: datos.getAll("marca") as string[] });
    setAbierto(false);
    iniciar(() => router.push(rutaConFiltros(ruta, nuevo)));
  }

  return (
    <form ref={ref} action={ruta} onSubmit={(e) => { e.preventDefault(); aplicar(); }} aria-label="Filtros" aria-busy={pendiente} className="space-y-4 lg:w-60 lg:shrink-0">
      {f.q && <input type="hidden" name="q" value={f.q} />}
      {f.solo && <input type="hidden" name="solo" value={f.solo} />}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          aria-expanded={abierto}
          aria-controls="panel-filtros"
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-campo px-5 text-[15px] font-semibold lg:hidden"
        >
          <SlidersHorizontal aria-hidden className="size-4" /> Filtros{activos > 0 && ` (${activos})`}
        </button>
        <select name="orden" aria-label="Ordenar por" defaultValue={f.orden} onChange={aplicar} className={cx(campo, "min-w-0 rounded-full")}>
          {Object.entries(ORDENES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>
      <div id="panel-filtros" className={cx("space-y-6 rounded-tarjeta border border-borde p-5 lg:block", !abierto && "hidden")}>
        <fieldset>
          <legend className="mb-2 font-semibold">Precio (RD$)</legend>
          <div className="flex items-center gap-2">
            <input name="min" inputMode="numeric" pattern="[0-9]*" aria-label="Precio mínimo" placeholder="Mín." defaultValue={f.min ?? ""} className={campo} />
            <input name="max" inputMode="numeric" pattern="[0-9]*" aria-label="Precio máximo" placeholder="Máx." defaultValue={f.max ?? ""} className={campo} />
          </div>
        </fieldset>
        {marcas.length > 0 && (
          <fieldset>
            <legend className="mb-1 font-semibold">Marca</legend>
            {marcas.map((m) => <Casilla key={m.slug} name="marca" value={m.slug} marcada={f.marcas.includes(m.slug)}>{m.name}</Casilla>)}
          </fieldset>
        )}
        <Casilla name="disponibles" value="1" marcada={f.disponibles}>Solo disponibles</Casilla>
        <Boton type="submit" variante="negro" className="w-full">Aplicar</Boton>
        {activos > 0 && (
          <Boton type="button" variante="texto" className="w-full" onClick={() => iniciar(() => router.push(rutaConFiltros(ruta, { q: f.q, solo: f.solo, orden: f.orden })))}>
            Quitar filtros
          </Boton>
        )}
      </div>
    </form>
  );
}
function Casilla({ name, value, marcada, children }: { name: string; value: string; marcada: boolean; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
      <input type="checkbox" name={name} value={value} defaultChecked={marcada} className="size-5 shrink-0 accent-tinta" />
      {children}
    </label>
  );
}
