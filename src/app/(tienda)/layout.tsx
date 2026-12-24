import Link from "next/link";
import { Suspense } from "react";
import { User } from "lucide-react";
import { Logo } from "@/components/logo";
import { Buscador } from "@/components/tienda/buscador";
import { AvisoAgregado, CarritoLateral } from "@/components/tienda/carrito-lateral";
import { ContadorCarrito, ContenidoCarrito } from "@/components/tienda/contenido-carrito";
import { EsqueletoPagina } from "@/components/ui/basicos";
import { BarraInferior, BarraInferiorActiva } from "@/components/tienda/navegacion";
import { usuarioActual } from "@/lib/auth";

export default function TiendaLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="hidden border-b border-borde lg:block">
        <div className="mx-auto flex h-20 max-w-7xl items-center gap-5 px-8">
          <Link href="/" aria-label="surtidom, inicio" className="rounded-xl"><Logo /></Link>
          <nav aria-label="Principal" className="flex gap-1 text-[15px] font-medium">
            <Link href="/categorias" className="inline-flex min-h-11 items-center rounded-full px-4 hover:bg-suave">Categorías</Link>
          </nav>
          <Buscador className="min-w-0 flex-1" />
          <Link href="/pedidos" className="inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium hover:bg-suave">Pedidos</Link>
          <Link href="/cuenta" className="inline-flex min-h-11 max-w-56 items-center gap-2 rounded-full px-4 text-[15px] font-medium hover:bg-suave">
            <User aria-hidden className="size-5 shrink-0" />
            <Suspense fallback="Cuenta"><NombreCuenta /></Suspense>
          </Link>
          <CarritoLateral contador={<Suspense fallback={null}><ContadorCarrito /></Suspense>}>
            <Suspense fallback={<EsqueletoPagina />}><ContenidoCarrito lateral /></Suspense>
          </CarritoLateral>
        </div>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-16 lg:pt-10">{children}</main>
      <AvisoAgregado />
      <Suspense fallback={<BarraInferior />}><BarraInferiorActiva contador={<Suspense fallback={null}><ContadorCarrito /></Suspense>} /></Suspense>
    </>
  );
}

async function NombreCuenta() {
  const usuario = await usuarioActual();
  return <span className="truncate">{usuario ? usuario.nombre.split(" ")[0] || "Cuenta" : "Entrar"}</span>;
}
