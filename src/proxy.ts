import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { esPrivada } from "@/lib/rutas";

/** Renueva la sesión y redirige a quien no ha entrado. No sustituye los permisos del servidor. */
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(lista) {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims && esPrivada(request.nextUrl.pathname)) {
    const destino = new URL("/entrar", request.url);
    destino.searchParams.set("volver", request.nextUrl.pathname);
    const redireccion = NextResponse.redirect(destino);
    respuesta.cookies.getAll().forEach((c) => redireccion.cookies.set(c));
    return redireccion;
  }
  return respuesta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand/|icon.svg|apple-icon|sw\\.js|sin-conexion\\.html|manifest.webmanifest|robots.txt|sitemap.xml).*)"],
};
