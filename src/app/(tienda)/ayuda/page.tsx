import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { FilaEnlace, Tarjeta } from "@/components/ui/basicos";
import { paginasAyuda } from "@/lib/catalogo";

export const metadata: Metadata = { title: "Ayuda" };

export default async function Ayuda() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Ayuda</h1>
      <Tarjeta className="divide-y divide-borde overflow-hidden p-0! sm:p-0!">
        {(await paginasAyuda()).map((p) => <FilaEnlace key={p.slug} href={`/ayuda/${p.slug}`} icono={FileText} titulo={p.title} />)}
      </Tarjeta>
    </div>
  );
}
