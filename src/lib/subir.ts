/** Reduce la foto en el teléfono antes de subirla: gasta menos datos y no llega con la ubicación oculta (EXIF). */
export async function reducirImagen(archivo: File, lado = 1600): Promise<Blob> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return new Promise((si, no) => lienzo.toBlob((b) => (b ? si(b) : no(new Error("imagen"))), "image/jpeg", 0.86));
}
export async function subirImagen(archivo: File, permiso: () => Promise<{ url: string; ruta: string } | { mensaje: string }>): Promise<{ ruta: string } | { mensaje: string }> {
  let foto: Blob;
  try {
    foto = await reducirImagen(archivo);
  } catch {
    return { mensaje: "No pudimos leer esa foto. Usa JPG, PNG o WebP." };
  }
  return subirBlob(foto, permiso);
}
export async function subirBlob(foto: Blob, permiso: () => Promise<{ url: string; ruta: string } | { mensaje: string }>): Promise<{ ruta: string } | { mensaje: string }> {
  try {
    const p = await permiso();
    if ("mensaje" in p) return p;
    const r = await fetch(p.url, { method: "PUT", headers: { "content-type": foto.type }, body: foto });
    return r.ok ? { ruta: p.ruta } : { mensaje: "La foto no llegó completa. Prueba otra vez." };
  } catch {
    return { mensaje: "No pudimos subir la foto. Revisa tu internet y prueba otra vez." };
  }
}
