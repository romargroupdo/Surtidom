import type { Metadata } from "next";
import { Suspense } from "react";
import { Heart } from "lucide-react";
import { Cuadricula, EsqueletoCuadricula } from "@/components/tienda/tarjeta-producto";
import { BotonEnlace, EstadoVacio } from "@/components/ui/basicos";
import { exigirUsuario } from "@/lib/auth";
import { misFavoritos, tarjetasPorId } from "@/lib/catalogo";

export const metadata: Metadata = { title: "Favoritos" };

export default function Favoritos() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Favoritos</h1>
      <Suspense fallback={<EsqueletoCuadricula />}><Contenido /></Suspense>
    </div>
  );
}
async function Contenido() {
  await exigirUsuario("/cuenta/favoritos");
  const productos = await tarjetasPorId([...(await misFavoritos())]);
  return productos.length ? <Cuadricula productos={productos} /> : (
    <EstadoVacio icono={Heart} titulo="Aún no tienes favoritos" accion={<BotonEnlace href="/categorias">Ver categorías</BotonEnlace>}>
      Toca el corazón de un producto para guardarlo aquí.
    </EstadoVacio>
  );
}
