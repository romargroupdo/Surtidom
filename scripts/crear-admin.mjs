// Da un rol interno a una cuenta ya registrada.
// Uso: npm run admin:crear -- correo@dominio.com [admin|almacen|repartidor]
import { createClient } from "@supabase/supabase-js";

const [correo, rol = "admin"] = process.argv.slice(2);
if (!correo || !["admin", "almacen", "repartidor"].includes(rol)) {
  console.error("Uso: npm run admin:crear -- correo@dominio.com [admin|almacen|repartidor]");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let usuario;
for (let page = 1; !usuario; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  usuario = data.users.find((u) => u.email === correo.toLowerCase());
  if (data.users.length < 1000) break;
}
if (!usuario) {
  console.error("Esa cuenta no existe. Regístrala primero en /crear-cuenta.");
  process.exit(1);
}
const { error } = await db.from("staff_members").upsert({ user_id: usuario.id, role: rol, is_active: true });
if (error) throw error;
console.log(`Listo: ${correo} ahora es ${rol}.`);
