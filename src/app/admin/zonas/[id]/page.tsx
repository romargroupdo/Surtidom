import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/admin/campos";
import { EditorZona, type ZonaInicial } from "@/components/admin/editor-zona";
import { almacenes, leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { paraCampoPesos } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Zona" };
export const instant = false;
const NUEVA: ZonaInicial = { nombre: "", costo: "", min: "1", max: "3", metodo: "motorista", gratisDesde: "", alRecibir: false, pesoIncluido: "", kiloExtra: "", almacen: "", activa: true, areas: [] };

export default async function Zona({ params }: PageProps<"/admin/zonas/[id]">) {
  await exigirRol("admin");
  const { id } = await params, db = await clienteSesion();
  const [z, p, m, bodegas] = await Promise.all([db.from("shipping_zones").select("*, shipping_zone_areas(municipality_code, sector)"), db.from("provinces").select("code, name").order("name"), db.from("municipalities").select("code, name, province_code").order("name"), almacenes()]);
  const zonas = leer(z), x = zonas.find((y) => y.id === id);
  if (!x && id !== "nueva") notFound();
  const de = new Map(zonas.flatMap((y) => (y.id === id ? [] : y.shipping_zone_areas.filter((a) => !a.sector).map((a) => [a.municipality_code, y.name] as const))));
  const territorio = leer(p).map((y) => ({ codigo: y.code, nombre: y.name, municipios: leer(m).filter((k) => k.province_code === y.code).map((k) => ({ codigo: k.code, nombre: k.name, zona: de.get(k.code) ?? null })) }));
  return (
    <div className="max-w-4xl space-y-6">
      <Encabezado volver={{ href: "/admin/zonas", texto: "Zonas y tarifas" }} titulo={x?.name ?? "Nueva zona"} />
      <EditorZona ejemplo={x?.is_example ?? false} territorio={territorio} almacenes={bodegas} inicial={x ? {
        id: x.id, nombre: x.name, costo: paraCampoPesos(x.cost_cents), min: String(x.min_days), max: String(x.max_days), metodo: x.method, gratisDesde: paraCampoPesos(x.free_from_cents), alRecibir: x.allows_cod,
        pesoIncluido: x.included_weight_grams == null ? "" : String(x.included_weight_grams), kiloExtra: x.extra_kg_cents ? paraCampoPesos(x.extra_kg_cents) : "", almacen: x.preferred_warehouse_id ?? "", activa: x.is_active,
        areas: x.shipping_zone_areas.map((a) => ({ municipio: a.municipality_code, sector: a.sector ?? "" })),
      } : NUEVA} />
    </div>
  );
}
