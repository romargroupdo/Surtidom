import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/components/ui/basicos";

export const claseCampo = "block h-12 w-full min-w-0 rounded-2xl border border-campo bg-white px-4 text-base placeholder:text-gris disabled:bg-suave";
export type Comun = { etiqueta: string; ayuda?: ReactNode; ocultarEtiqueta?: boolean };

export function Marco({ id, etiqueta, ayuda, ocultarEtiqueta, className, children }: Comun & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className={ocultarEtiqueta ? "sr-only" : "mb-1.5 block text-[15px] font-medium"}>{etiqueta}</label>
      {children}
      {ayuda && <p id={`${id}-a`} className="mt-1.5 text-sm text-gris">{ayuda}</p>}
    </div>
  );
}
export function Entrada({ etiqueta, ayuda, ocultarEtiqueta, className, ...p }: Comun & ComponentProps<"input">) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, ocultarEtiqueta, className }}><input id={id} aria-describedby={ayuda ? `${id}-a` : undefined} className={claseCampo} {...p} /></Marco>;
}
export function Area({ etiqueta, ayuda, ocultarEtiqueta, className, ...p }: Comun & ComponentProps<"textarea">) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, ocultarEtiqueta, className }}><textarea id={id} rows={4} aria-describedby={ayuda ? `${id}-a` : undefined} className={cx(claseCampo, "h-auto py-3")} {...p} /></Marco>;
}
export function Selector({ etiqueta, ayuda, ocultarEtiqueta, className, ...p }: Comun & ComponentProps<"select">) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, ocultarEtiqueta, className }}><select id={id} aria-describedby={ayuda ? `${id}-a` : undefined} className={claseCampo} {...p} /></Marco>;
}
export function Casilla({ etiqueta, className, ...p }: { etiqueta: ReactNode } & ComponentProps<"input">) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-center gap-3 text-[15px]", className)}>
      <input type="checkbox" className="size-5 shrink-0 accent-tinta" {...p} /><span>{etiqueta}</span>
    </label>
  );
}

export function Encabezado({ titulo, volver, children }: { titulo: ReactNode; volver?: { href: string; texto: string }; children?: ReactNode }) {
  return (
    <div>
      {volver && <Link href={volver.href} className="inline-flex min-h-11 items-center text-[15px] text-gris underline underline-offset-4 hover:text-tinta print:hidden">{volver.texto}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{titulo}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}
export const Seccion = ({ titulo, children, className }: { titulo: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx("min-w-0 space-y-4 rounded-tarjeta border border-borde bg-white p-5 sm:p-6", className)}><h2 className="text-lg font-bold">{titulo}</h2>{children}</section>
);
/** Reparte las secciones en dos columnas cuando hay ancho, para no dejar media pantalla vacía. Con `ancho`, espera a pantallas más grandes. */
export const Columnas = ({ children, ancho, className }: { children: ReactNode; ancho?: boolean; className?: string }) => (
  <div className={cx("grid gap-6 [&>*]:min-w-0", ancho ? "2xl:grid-cols-2 2xl:items-start" : "xl:grid-cols-2 xl:items-start", className)}>{children}</div>
);
export const Lista = ({ children, className }: { children: ReactNode; className?: string }) => <ul className={cx("divide-y divide-borde rounded-tarjeta border border-borde", className)}>{children}</ul>;

/** Enlaces de filtro en píldoras; conserva los demás parámetros. */
export function Pildoras({ etiqueta, base, clave, valor, opciones, otros = {} }: { etiqueta: string; base: string; clave: string; valor: string; opciones: [string, string][]; otros?: Record<string, string> }) {
  return (
    <nav aria-label={etiqueta} className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {opciones.map(([v, t]) => (
        <Link key={v} href={direccion(base, { ...otros, [clave]: v })} aria-current={v === valor ? "true" : undefined}
          className={cx("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-medium", v === valor ? "bg-tinta text-white" : "bg-suave hover:bg-borde")}>{t}</Link>
      ))}
    </nav>
  );
}
export function direccion(base: string, q: Record<string, string | number | undefined>) {
  const s = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === undefined || v === "" ? [] : [[k, String(v)]])));
  return s.size ? `${base}?${s}` : base;
}
export function Paginas({ base, pagina, total, por, otros = {} }: { base: string; pagina: number; total: number; por: number; otros?: Record<string, string> }) {
  const ultima = Math.max(1, Math.ceil(total / por));
  if (ultima === 1) return null;
  const clase = "inline-flex min-h-11 items-center rounded-full border border-campo px-5 font-medium hover:bg-suave";
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
      {pagina > 1 ? <Link href={direccion(base, { ...otros, pagina: pagina - 1 })} className={clase}>Anterior</Link> : <span />}
      <span className="text-[15px] text-gris">{pagina} de {ultima}</span>
      {pagina < ultima ? <Link href={direccion(base, { ...otros, pagina: pagina + 1 })} className={clase}>Siguiente</Link> : <span />}
    </nav>
  );
}
export function Buscar({ base, valor, etiqueta, otros = {} }: { base: string; valor: string; etiqueta: string; otros?: Record<string, string> }) {
  return (
    <form action={base} role="search" className="flex gap-2">
      {Object.entries(otros).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <Entrada etiqueta={etiqueta} ocultarEtiqueta name="q" type="search" defaultValue={valor} placeholder={etiqueta} maxLength={80} className="flex-1" />
      <button className="min-h-12 rounded-full bg-tinta px-5 font-semibold text-white hover:bg-[#2b281d]">Buscar</button>
    </form>
  );
}
