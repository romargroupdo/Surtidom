// Genera los tipos de TypeScript desde la base local.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const tipos = execSync("npx supabase gen types typescript --schema public", { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1e8 });
if (!tipos.includes("export type Database")) throw new Error("Supabase no devolvió tipos");
writeFileSync("src/lib/supabase/types.ts", tipos);
console.log("Tipos actualizados.");
