export const SITIO = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const urlArchivo = (bucket: "productos" | "banners", ruta: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${ruta.split("/").map(encodeURIComponent).join("/")}`;
