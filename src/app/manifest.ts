import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "surtidom",
    short_name: "surtidom",
    description: "Accesorios de tecnología al detalle y al por mayor.",
    lang: "es-DO",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#FFD21F",
    categories: ["shopping"],
    icons: [
      { src: "/brand/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icono-512-adaptable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/brand/surtidom-simbolo.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Buscar", url: "/buscar" },
      { name: "Mis pedidos", url: "/pedidos" },
      { name: "Rastrear pedido", url: "/rastreo" },
    ],
  };
}
