import "server-only";
import { clienteSesion } from "@/lib/supabase/server";

/** RLS solo devuelve las propias; el filtro evita que un administrador vea aquí las de todos. */
export async function misDirecciones(usuarioId: string) {
  const { data, error } = await (await clienteSesion())
    .from("addresses")
    .select("id, label, municipality_code, sector, street, house_number, reference, phone, latitude, longitude, recipient_document, postal_code, is_default, municipalities(name), provinces(name)")
    .eq("user_id", usuarioId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("No se pudieron leer las direcciones", { cause: error });
  return data.map((d) => ({
    id: d.id, etiqueta: d.label, principal: d.is_default, telefono: d.phone as string,
    municipio: d.municipality_code, nombreMunicipio: d.municipalities?.name ?? "", nombreProvincia: d.provinces?.name ?? "",
    sector: d.sector, calle: d.street, numero: d.house_number, referencia: d.reference,
    latitud: d.latitude ?? undefined, longitud: d.longitude ?? undefined,
    documento: d.recipient_document ?? undefined, codigoPostal: d.postal_code ?? undefined,
  }));
}
export type DireccionGuardada = Awaited<ReturnType<typeof misDirecciones>>[number];
