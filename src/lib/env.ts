import "server-only";
import { z } from "zod";

const esquema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  SUPABASE_SECRET_KEY: z.string().min(20),
  RATE_LIMIT_SALT: z.string().min(16),
});

let cache: z.infer<typeof esquema> | undefined;

/** Variables del servidor. Falla con un mensaje claro si falta alguna. */
export function env() {
  if (cache) return cache;
  const r = esquema.safeParse(process.env);
  if (!r.success) {
    const faltan = r.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Faltan variables de entorno o no son válidas: ${faltan}. Revisa .env.example.`);
  }
  return (cache = r.data);
}
