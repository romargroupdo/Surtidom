import type { Metadata } from "next";
import { Suspense } from "react";
import { Buscador } from "@/components/tienda/buscador";
import { Listado } from "@/components/tienda/listado";
import { EsqueletoCuadricula } from "@/components/tienda/tarjeta-producto";
import { leerFiltros } from "@/lib/filtros";

export const metadata: Metadata = { title: "Buscar", robots: { index: false } };

export default function Buscar({ searchParams }: PageProps<"/buscar">) {
  return <Suspense fallback={<EsqueletoCuadricula />}><Contenido searchParams={searchParams} /></Suspense>;
}
async function Contenido({ searchParams }: Pick<PageProps<"/buscar">, "searchParams">) {
  const f = leerFiltros(await searchParams);
  const titulo = f.q ? `Resultados para "${f.q}"` : f.solo === "ofertas" ? "Ofertas" : f.solo === "combos" ? "Combos" : f.orden === "vendidos" ? "Más vendidos" : f.orden === "nuevos" ? "Recién llegados" : "Todos los productos";
  return (
    <div className="space-y-5">
      <Buscador q={f.q} className="lg:hidden" />
      <h1 className="break-words text-2xl font-bold tracking-tight lg:text-3xl">{titulo}</h1>
      <Listado ruta="/buscar" filtros={f} />
    </div>
  );
}
