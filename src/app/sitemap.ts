import type { MetadataRoute } from "next";
import { categoriasConProductos, slugsPublicables } from "@/lib/catalogo";
import { SITIO } from "@/lib/sitio";

/** Los productos de EJEMPLO no se incluyen. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cats, productos] = await Promise.all([categoriasConProductos(), slugsPublicables()]);
  return [
    { url: SITIO },
    { url: `${SITIO}/categorias` },
    ...cats.map((c) => ({ url: `${SITIO}/categorias/${c.slug}` })),
    ...productos.map((p) => ({ url: `${SITIO}/producto/${p.slug}`, lastModified: p.updated_at })),
  ];
}
