import Form from "next/form";
import { Search } from "lucide-react";
import { cx } from "@/components/ui/basicos";

export function Buscador({ q = "", enfocar, className }: { q?: string; enfocar?: boolean; className?: string }) {
  return (
    <Form action="/buscar" role="search" className={cx("relative", className)}>
      <input
        key={q}
        type="search"
        name="q"
        defaultValue={q}
        maxLength={80}
        autoFocus={enfocar}
        aria-label="Buscar productos"
        placeholder="Busca cargadores, cables…"
        className="h-12 w-full rounded-full bg-suave pl-5 pr-14 text-base placeholder:text-gris"
      />
      <button type="submit" aria-label="Buscar" className="absolute right-0.5 top-0.5 grid size-11 place-items-center rounded-full bg-tinta text-white">
        <Search aria-hidden className="size-5" />
      </button>
    </Form>
  );
}
