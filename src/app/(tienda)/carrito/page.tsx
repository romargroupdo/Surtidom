import type { Metadata } from "next";
import { Suspense } from "react";
import { ContenidoCarrito } from "@/components/tienda/contenido-carrito";
import { EsqueletoPagina } from "@/components/ui/basicos";

export const metadata: Metadata = { title: "Carrito" };

export default function Carrito() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Carrito</h1>
      <Suspense fallback={<EsqueletoPagina />}><ContenidoCarrito /></Suspense>
    </div>
  );
}
