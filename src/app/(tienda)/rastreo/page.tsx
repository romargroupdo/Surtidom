import type { Metadata } from "next";
import { Suspense } from "react";
import { Rastrear } from "@/components/tienda/rastrear";

export const metadata: Metadata = { title: "Rastrear pedido", description: "Consulta en qué va tu pedido con su número y los últimos 4 dígitos de tu teléfono." };

export default function PaginaRastreo({ searchParams }: PageProps<"/rastreo">) {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Rastrear pedido</h1>
      <Suspense fallback={<Esqueleto />}><ConNumero searchParams={searchParams} /></Suspense>
    </div>
  );
}
async function ConNumero({ searchParams }: Pick<PageProps<"/rastreo">, "searchParams">) {
  const { pedido } = await searchParams;
  return <Rastrear numero={typeof pedido === "string" ? pedido.slice(0, 16) : ""} />;
}
/** No es un formulario: lo que se escribiera en él se perdería al llegar el definitivo. */
const Esqueleto = () => (
  <div role="status" aria-label="Cargando" className="space-y-5">{[76, 76, 48].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-suave motion-reduce:animate-none" style={{ height: h }} />)}</div>
);
