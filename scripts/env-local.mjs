// Crea .env.local con las claves de Supabase local. No sobrescribe uno existente.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local") && !process.argv.includes("--forzar")) {
  console.log(".env.local ya existe. Usa -- --forzar para regenerarlo.");
  process.exit(0);
}
const s = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const publica = s.PUBLISHABLE_KEY ?? s.ANON_KEY;
const secreta = s.SECRET_KEY ?? s.SERVICE_ROLE_KEY;
if (!s.API_URL || !publica || !secreta) throw new Error("Supabase local no respondió. Corre: npm run db:iniciar");
writeFileSync(".env.local", `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publica}
SUPABASE_SECRET_KEY=${secreta}
NEXT_PUBLIC_SITE_URL=http://localhost:3000
RATE_LIMIT_SALT=${randomBytes(24).toString("hex")}
`);
console.log(".env.local creado.");
