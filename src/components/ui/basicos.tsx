import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, Info, type LucideIcon } from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variantes = {
  principal: "bg-amarillo text-tinta hover:bg-[#f5c400]",
  negro: "bg-tinta text-white hover:bg-[#2b281d] sobre-negro",
  borde: "border border-campo bg-white text-tinta hover:bg-suave",
  texto: "text-tinta underline underline-offset-4 hover:bg-suave",
};
const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

type Variante = keyof typeof variantes;
export function Boton({ variante = "principal", className, ...p }: ComponentProps<"button"> & { variante?: Variante }) {
  return <button className={cx(base, variantes[variante], className)} {...p} />;
}
export function BotonEnlace({ variante = "principal", className, ...p }: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link className={cx(base, variantes[variante], className)} {...p} />;
}

export function Tarjeta({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("rounded-tarjeta border border-borde bg-white p-5 sm:p-6", className)} {...p} />;
}

export function TituloSeccion({ children, href, enlace = "Ver todo" }: { children: ReactNode; href?: string; enlace?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-xl font-bold tracking-tight lg:text-2xl">{children}</h2>
      {href && (
        <Link href={href} className="-mr-2 inline-flex min-h-11 items-center rounded-full px-2 text-sm text-gris hover:text-tinta">
          {enlace}
        </Link>
      )}
    </div>
  );
}

export function EstadoVacio({ icono: Icono, titulo, children, accion }: { icono: LucideIcon; titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-tarjeta bg-suave px-6 py-12 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-full bg-white">
        <Icono aria-hidden className="size-6" />
      </span>
      <h2 className="text-lg font-bold">{titulo}</h2>
      {children && <p className="mt-1 max-w-sm text-gris">{children}</p>}
      {accion && <div className="mt-6">{accion}</div>}
    </div>
  );
}

const avisos = {
  info: { icono: Info, clase: "border-borde bg-suave text-tinta" },
  exito: { icono: CheckCircle2, clase: "border-exito/30 bg-exito/5 text-exito" },
  error: { icono: AlertCircle, clase: "border-error/30 bg-error/5 text-error" },
};
export function Aviso({ tipo = "info", children }: { tipo?: keyof typeof avisos; children: ReactNode }) {
  const { icono: Icono, clase } = avisos[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={cx("flex gap-3 rounded-2xl border p-4 text-[15px]", clase)}>
      <Icono aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Etiqueta({ tono = "neutro", children }: { tono?: "neutro" | "amarillo" | "exito" | "error"; children: ReactNode }) {
  const tonos = {
    neutro: "bg-suave text-tinta",
    amarillo: "bg-amarillo text-tinta",
    exito: "bg-exito text-white",
    error: "bg-error text-white",
  };
  return <span className={cx("inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold", tonos[tono])}>{children}</span>;
}

export const Esqueleto = ({ className }: { className?: string }) => (
  <div aria-hidden className={cx("animate-pulse rounded-2xl bg-suave", className)} />
);

export function EsqueletoPagina() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Cargando</span>
      <Esqueleto className="h-9 w-52" />
      <Esqueleto className="h-28" />
      <Esqueleto className="h-28" />
    </div>
  );
}

export function FilaEnlace({ href, icono: Icono, titulo, detalle }: { href: string; icono: LucideIcon; titulo: string; detalle?: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-suave focus-visible:-outline-offset-2">
      <Icono aria-hidden className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{titulo}</span>
        {detalle && <span className="block text-sm text-gris">{detalle}</span>}
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-gris" />
    </Link>
  );
}
