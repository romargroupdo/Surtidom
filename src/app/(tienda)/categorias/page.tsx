import type { Metadata } from "next";
import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { IconoCategoria } from "@/components/tienda/iconos";
import { EstadoVacio } from "@/components/ui/basicos";
import { categoriasConProductos } from "@/lib/catalogo";

export const metadata: Metadata = { title: "Categorías" };

export default async function Categorias() {
  const lista = await categoriasConProductos();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Categorías</h1>
      {lista.length === 0 && <EstadoVacio icono={PackageOpen} titulo="Estamos preparando el catálogo">Las categorías aparecerán aquí cuando haya productos publicados.</EstadoVacio>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-5">
        {lista.map((c) => (
          <li key={c.slug}>
            <Link href={`/categorias/${c.slug}`} className="flex min-h-32 flex-col justify-between rounded-tarjeta border border-borde p-5 hover:bg-suave">
              <span className="grid size-12 place-items-center rounded-full bg-suave"><IconoCategoria nombre={c.icon} className="size-5" /></span>
              <span className="font-titulo text-lg font-bold">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
