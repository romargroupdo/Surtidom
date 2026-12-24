import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageCircle, ShieldCheck } from "lucide-react";
import { Corazon } from "@/components/tienda/corazon";
import { EntregaEstimada } from "@/components/tienda/entrega-estimada";
import { FichaProducto } from "@/components/tienda/ficha-producto";
import { FilaProductos } from "@/components/tienda/tarjeta-producto";
import { buscar, cobertura, datosMayor, misFavoritos, producto, whatsappTienda, type Producto } from "@/lib/catalogo";
import { SITIO, urlArchivo } from "@/lib/sitio";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const p = await producto((await params).slug);
  if (!p) return { title: "Producto no encontrado" };
  const url = `/producto/${p.slug}`;
  return {
    title: p.nombre,
    description: p.descripcion,
    alternates: { canonical: url },
    openGraph: { title: p.nombre, description: p.descripcion, url, type: "website" },
    robots: p.ejemplo ? { index: false } : undefined,
  };
}

/** Datos para buscadores: siempre el precio al detalle. */
function datosEstructurados(p: Producto) {
  const url = `${SITIO}/producto/${p.slug}`;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nombre,
    description: p.descripcion,
    url,
    image: p.imagenes.map((i) => urlArchivo("productos", i.ruta)),
    ...(p.marca && { brand: { "@type": "Brand", name: p.marca } }),
    offers: p.variantes.map((v) => ({
      "@type": "Offer", sku: v.sku, name: v.nombre, url, priceCurrency: "DOP", price: (v.vigente / 100).toFixed(2),
      availability: `https://schema.org/${v.existencia === "agotado" ? "OutOfStock" : "InStock"}`,
    })),
  }).replaceAll("<", "\\u003c");
}

export default async function PaginaProducto({ params }: PageProps<"/producto/[slug]">) {
  const p = (await producto((await params).slug)) ?? notFound();
  const [zonas, whatsapp, parecidos] = await Promise.all([cobertura(), whatsappTienda(), buscar({ categoria: p.categoria?.slug, limite: 6 })]);
  const relacionados = parecidos.productos.filter((x) => x.id !== p.id);
  if (relacionados.length < 5) {
    const vistos = new Set([p.id, ...relacionados.map((x) => x.id)]);
    relacionados.push(...(await buscar({ limite: 12, disponibles: true })).productos.filter((x) => !vistos.has(x.id)));
  }
  const compartir = `https://wa.me/?text=${encodeURIComponent(`${p.nombre} en surtidom: ${SITIO}/producto/${p.slug}`)}`;

  return (
    <div className="space-y-12">
      {!p.ejemplo && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: datosEstructurados(p) }} />}
      <div className="space-y-4">
        {p.categoria && (
          <nav aria-label="Ruta" className="flex items-center gap-2 text-sm text-gris">
            <Link href="/" className="inline-flex min-h-11 items-center hover:text-tinta">Inicio</Link>
            <span aria-hidden>/</span>
            <Link href={`/categorias/${p.categoria.slug}`} className="inline-flex min-h-11 items-center hover:text-tinta">{p.categoria.name}</Link>
          </nav>
        )}
        <FichaProducto
          producto={p}
          mayor={datosMayor(p.id, p.variantes.map((v) => v.id))}
          acciones={<Suspense fallback={<Corazon id={p.id} nombre={p.nombre} activo={false} className="shrink-0 bg-suave" />}><Favorito id={p.id} nombre={p.nombre} /></Suspense>}
        >
          <EntregaEstimada cobertura={zonas} whatsapp={whatsapp} />
          {p.garantia && (
            <Link href="/ayuda/garantia" className="flex min-h-14 items-center gap-3 rounded-tarjeta bg-suave px-5 py-3 text-[15px] hover:bg-borde">
              <ShieldCheck aria-hidden className="size-5 shrink-0" />
              <span><strong className="block font-semibold">Garantía</strong>{p.garantia}</span>
            </Link>
          )}
          <a href={compartir} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-campo px-6 font-semibold hover:bg-suave">
            <MessageCircle aria-hidden className="size-5" /> Compartir por WhatsApp
          </a>
          {p.incluye.length > 0 && (
            <section>
              <h2 className="text-lg font-bold">Este combo incluye</h2>
              <ul className="mt-1">
                {p.incluye.map((i) => (
                  <li key={i.slug}><Link href={`/producto/${i.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{i.cantidad} × {i.nombre} ({i.variante})</Link></li>
                ))}
              </ul>
            </section>
          )}
          {p.descripcion && (
            <section>
              <h2 className="text-lg font-bold">Descripción</h2>
              <p className="mt-2 whitespace-pre-line leading-7">{p.descripcion}</p>
            </section>
          )}
        </FichaProducto>
      </div>
      <FilaProductos titulo="También te puede interesar" productos={relacionados.slice(0, 5)} />
    </div>
  );
}

async function Favorito({ id, nombre }: { id: string; nombre: string }) {
  return <Corazon id={id} nombre={nombre} activo={(await misFavoritos()).has(id)} className="shrink-0 bg-suave" />;
}
