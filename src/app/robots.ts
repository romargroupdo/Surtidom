import type { MetadataRoute } from "next";
import { SITIO } from "@/lib/sitio";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/reparto", "/cuenta", "/auth", "/carrito", "/pagar", "/pedidos"] }, sitemap: `${SITIO}/sitemap.xml` };
}
