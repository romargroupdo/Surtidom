import sharp from "sharp";
import { producto } from "@/lib/catalogo";
import { urlArchivo } from "@/lib/sitio";

export const alt = "Foto del producto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

/** JPEG liviano: es lo que WhatsApp muestra con más seguridad en la vista previa. */
export default async function Imagen({ params }: { params: Promise<{ slug: string }> }) {
  const p = await producto((await params).slug);
  if (!p) return new Response(null, { status: 404 });
  const fondo = sharp({ create: { ...size, channels: 3, background: "#F6F5F1" } });
  if (p.imagenes[0]) {
    const r = await fetch(urlArchivo("productos", p.imagenes[0].ruta));
    if (r.ok) {
      const foto = await sharp(Buffer.from(await r.arrayBuffer())).resize(590, 590, { fit: "inside" }).toBuffer();
      fondo.composite([{ input: foto, gravity: "centre" }]);
    }
  }
  return new Response(new Uint8Array(await fondo.jpeg({ quality: 82 }).toBuffer()), {
    headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=3600" },
  });
}
