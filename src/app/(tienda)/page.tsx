import Link from "next/link";
import { Suspense } from "react";
import { PackageOpen, Search } from "lucide-react";
import { CarruselBanners } from "@/components/tienda/carrusel-banners";
import { IconoCategoria } from "@/components/tienda/iconos";
import { FilaProductos } from "@/components/tienda/tarjeta-producto";
import { EstadoVacio, TituloSeccion } from "@/components/ui/basicos";
import { usuarioActual } from "@/lib/auth";
import { buscar, categoriasConProductos } from "@/lib/catalogo";

export default async function Inicio() {
  const [lista, nuevos, vendidos, ofertas, combos] = await Promise.all([
    categoriasConProductos(),
    buscar({ orden: "nuevos", limite: 10 }),
    buscar({ orden: "vendidos", limite: 5 }),
    buscar({ solo: "ofertas", limite: 5 }),
    buscar({ solo: "combos", limite: 5 }),
  ]);
  return (
    <div className="space-y-8 lg:space-y-12">
      <div className="flex items-center justify-between gap-4 lg:hidden">
        <div className="min-w-0">
          <p className="text-sm text-gris">Tecnología y ferretería</p>
          <Suspense fallback={<Saludo />}><SaludoUsuario /></Suspense>
        </div>
        <Link href="/buscar" aria-label="Buscar" className="grid size-12 shrink-0 place-items-center rounded-full bg-suave hover:bg-borde">
          <Search aria-hidden className="size-5" />
        </Link>
      </div>

      <CarruselBanners />

      {lista.length > 0 && <section className="space-y-4">
        <TituloSeccion href="/categorias" enlace="Ver todas">Categorías</TituloSeccion>
        <ul className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
          <li className="shrink-0"><Link href="/buscar" className="inline-flex min-h-11 items-center rounded-full bg-tinta px-5 text-[15px] font-medium text-white">Todo</Link></li>
          {lista.map((c) => (
            <li key={c.slug} className="shrink-0">
              <Link href={`/categorias/${c.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-borde px-5 text-[15px] font-medium hover:bg-suave">
                <IconoCategoria nombre={c.icon} className="size-4" />
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>}

      {nuevos.total === 0 && (
        <EstadoVacio icono={PackageOpen} titulo="Estamos preparando el catálogo">Los productos aparecerán aquí cuando estén publicados.</EstadoVacio>
      )}
      <FilaProductos titulo="Recién llegados" href="/buscar?orden=nuevos" productos={nuevos.productos} />
      <FilaProductos titulo="Más vendidos" href="/buscar?orden=vendidos" productos={vendidos.productos} />
      <FilaProductos titulo="Ofertas" href="/buscar?solo=ofertas" productos={ofertas.productos} />
      <FilaProductos titulo="Combos" href="/buscar?solo=combos" productos={combos.productos} />
    </div>
  );
}

const Saludo = ({ nombre }: { nombre?: string }) => (
  <h1 className="truncate text-2xl font-bold tracking-tight">{nombre ? `Hola, ${nombre}` : "Hola"}</h1>
);
async function SaludoUsuario() {
  return <Saludo nombre={(await usuarioActual())?.nombre.split(" ")[0]} />;
}
