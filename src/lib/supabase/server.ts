import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import type { Database } from "@/lib/supabase/types";

/** Cliente con la sesión del usuario: todo pasa por RLS. */
export async function clienteSesion() {
  const jar = await cookies();
  await io(); // Supabase lee la hora para saber si la sesión venció: solo durante la petición.
  const e = env();
  return createServerClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // En un Server Component no se pueden escribir cookies; las renueva proxy.ts.
        }
      },
    },
  });
}

/** Cliente anónimo, sin sesión: solo ve lo público. Sirve dentro de "use cache". */
export function clientePublico() {
  const e = env();
  return createClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Salta RLS. Úsalo solo tras verificar permisos y nunca devuelvas su resultado completo al navegador. */
export function clienteSecreto() {
  const e = env();
  return createClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
