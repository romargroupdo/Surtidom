import type { NextConfig } from "next";

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:45321");
const esLocal = ["127.0.0.1", "localhost"].includes(supabase.hostname);

// Sin esto, los enlaces compartidos y el mapa del sitio saldrían con http://localhost:3000.
if (process.env.VERCEL_ENV === "production") {
  if (esLocal) throw new Error("NEXT_PUBLIC_SUPABASE_URL debe ser la de Supabase en la nube.");
  if (!process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://")) throw new Error("Falta NEXT_PUBLIC_SITE_URL con la dirección https:// de la tienda.");
}

// Las páginas se sirven precalculadas, así que no pueden llevar un "nonce" por visita: los scripts en línea de Next se permiten,
// pero ningún otro sitio puede cargar código, recibir datos ni meter la tienda en un marco.
// Mapa y buscador de direcciones: solo entregan datos, nunca código.
const MAPA = "https://tiles.openfreemap.org https://photon.komoot.io";
const politica = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase.origin} https://tile.openstreetmap.org`,
  "font-src 'self'",
  `connect-src 'self' ${supabase.origin} ${supabase.origin.replace(/^http/, "ws")} ${MAPA}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("/storage/v1/object/public/**", supabase)],
    // Next bloquea direcciones locales; solo se permite con Supabase en la PC.
    dangerouslyAllowLocalIP: esLocal,
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: politica },
          ...(esLocal ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
        ],
      },
      // El recorte de fotos corre aparte y con su propia política: solo ahí se permite WebAssembly.
      { source: "/recorte/obrero.mjs", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" }, { key: "Cache-Control", value: "no-cache" }] },
      { source: "/recorte/:modelo(.*\\.onnx)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }, // cambia de nombre si cambia
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
