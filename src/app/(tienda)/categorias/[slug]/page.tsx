import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { Listado } from "@/components/tienda/listado";
import { EsqueletoCuadricula } from "@/components/tienda/tarjeta-producto";
import { categorias } from "@/lib/catalogo";
import { leerFiltros } from "@/lib/filtros";

const encontrar = async (slug: string) => (await categorias()).find((c) => c.slug === slug);

export async function generateStaticParams() {
  return (await categorias()).map(({ slug }) => ({ slug }));
}
export async function generateMetadata({ params }: PageProps<"/categorias/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await encontrar(slug);
  return { title: c?.name, description: c && `${c.name} al detalle y al por mayor, con entrega en República Dominicana.`, alternates: { canonical: `/categorias/${slug}` } };
}
export const instant = false;

export default async function Categoria({ params, searchParams }: PageProps<"/categorias/[slug]">) {
  const c = (await encontrar((await params).slug)) ?? notFound();
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">{c.name}</h1>
        <Link href="/buscar" aria-label="Buscar" className="grid size-12 shrink-0 place-items-center rounded-full bg-suave hover:bg-borde lg:hidden"><Search aria-hidden className="size-5" /></Link>
      </div>
      <Suspense fallback={<EsqueletoCuadricula />}><Contenido slug={c.slug} searchParams={searchParams} /></Suspense>
    </div>
  );
}
async function Contenido({ slug, searchParams }: { slug: string; searchParams: PageProps<"/categorias/[slug]">["searchParams"] }) {
  return <Listado ruta={`/categorias/${slug}`} categoria={slug} filtros={{ ...leerFiltros(await searchParams), q: "", solo: null }} />;
}
