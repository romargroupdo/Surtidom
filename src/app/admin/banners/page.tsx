import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado, Lista } from "@/components/admin/campos";
import { BotonEnlace, Etiqueta } from "@/components/ui/basicos";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { fechaHora } from "@/lib/formato";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Banners" };
export const instant = false;

export default async function Banners() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("banners").select("id, title, body, is_active, is_example, starts_at, ends_at").order("sort_order"));
  return (
    <div className="space-y-6">
      <Encabezado titulo="Banners"><BotonEnlace href="/admin/banners/nuevo">Nuevo banner</BotonEnlace></Encabezado>
      <Lista>{filas.map((b) => <li key={b.id}><Link href={`/admin/banners/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 hover:bg-suave"><span className="min-w-0"><strong className="block">{b.title}</strong><span className="block text-sm text-gris">{b.body}</span>{(b.starts_at || b.ends_at) && <span className="block text-sm text-gris">{b.starts_at && `Desde ${fechaHora(b.starts_at)}`} {b.ends_at && `hasta ${fechaHora(b.ends_at)}`}</span>}</span><span className="flex gap-1.5">{b.is_example && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}<Etiqueta tono={b.is_active ? "exito" : "neutro"}>{b.is_active ? "Activo" : "Oculto"}</Etiqueta></span></Link></li>)}</Lista>
    </div>
  );
}
