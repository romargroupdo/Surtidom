import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Etiqueta } from "@/components/ui/basicos";
import { paginasAyuda } from "@/lib/catalogo";

const buscar = async (slug: string) => (await paginasAyuda()).find((p) => p.slug === slug);

export async function generateStaticParams() {
  return (await paginasAyuda()).map(({ slug }) => ({ slug }));
}
export async function generateMetadata({ params }: PageProps<"/ayuda/[slug]">): Promise<Metadata> {
  const p = await buscar((await params).slug);
  return { title: p?.title, robots: p?.is_draft ? { index: false } : undefined };
}
export const instant = false;

export default async function PaginaAyuda({ params }: PageProps<"/ayuda/[slug]">) {
  const pagina = (await buscar((await params).slug)) ?? notFound();
  return (
    <article className="mx-auto max-w-2xl space-y-4">
      {pagina.is_draft && <Etiqueta tono="amarillo">BORRADOR</Etiqueta>}
      <h1 className="text-3xl font-bold tracking-tight">{pagina.title}</h1>
      {pagina.content.split(/\n{2,}/).map((parrafo) => <p key={parrafo} className="leading-7">{parrafo}</p>)}
    </article>
  );
}
