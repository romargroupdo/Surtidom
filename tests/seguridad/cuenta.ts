import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Se registra como cualquier cliente, confirma el correo y deja la sesión abierta. */
export async function registrarse(db: SupabaseClient, servidor: SupabaseClient, email: string, data = {}): Promise<string> {
  const password = randomUUID();
  const r = await db.auth.signUp({ email, password, options: { data } });
  if (r.error) throw r.error;
  const id = r.data.user!.id;
  if (!r.data.session) {
    const c = await servidor.auth.admin.updateUserById(id, { email_confirm: true });
    if (c.error) throw c.error;
    const s = await db.auth.signInWithPassword({ email, password });
    if (s.error) throw s.error;
  }
  return id;
}
