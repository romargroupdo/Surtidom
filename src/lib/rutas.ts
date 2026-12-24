/** Rutas que exigen sesión. proxy.ts redirige; cada página vuelve a comprobarlo. */
export const RUTAS_PRIVADAS = ["/cuenta", "/admin", "/reparto"];

export const esPrivada = (ruta: string) =>
  RUTAS_PRIVADAS.some((r) => ruta === r || ruta.startsWith(`${r}/`));

/** Solo acepta rutas internas, para que "volver" no lleve a otro sitio. */
export function rutaSegura(valor: unknown, porDefecto = "/cuenta"): string {
  if (typeof valor !== "string" || !valor.startsWith("/") || /[\\\u0000-\u001f]/.test(valor)) return porDefecto;
  const url = new URL(valor, "http://interno.invalid");
  if (url.origin !== "http://interno.invalid" || url.pathname.startsWith("//")) return porDefecto;
  return url.pathname + url.search;
}
