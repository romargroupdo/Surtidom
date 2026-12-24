import Link from "next/link";
import { SearchX } from "lucide-react";
import { PanelFiltros } from "@/components/tienda/panel-filtros";
import { Cuadricula, FilaProductos } from "@/components/tienda/tarjeta-producto";
import { BotonEnlace, EstadoVacio } from "@/components/ui/basicos";
import { buscar, marcas } from "@/lib/catalogo";
import { POR_PAGINA, rutaConFiltros, type Filtros } from "@/lib/filtros";

export async function Listado({ ruta, categoria, filtros }: { ruta: string; categoria?: string; filtros: Filtros }) {
  const [{ productos, total }, listaMarcas] = await Promise.all([buscar({ ...filtros, categoria }), marcas()]);
  const paginas = Math.ceil(total / POR_PAGINA);
  return (
    <div className="space-y-4 lg:flex lg:items-start lg:gap-8 lg:space-y-0">
      <PanelFiltros key={rutaConFiltros(ruta, filtros)} ruta={ruta} filtros={filtros} marcas={listaMarcas} />
      <div className="min-w-0 flex-1 space-y-4">
        <p role="status" className="text-sm text-gris">{total === 1 ? "1 producto" : `${total} productos`}</p>
        {productos.length ? <Cuadricula productos={productos} /> : <SinResultados filtros={filtros} ruta={ruta} />}
        {paginas > 1 && (
          <nav aria-label="Páginas" className="flex items-center justify-center gap-3 pt-4">
            {filtros.pagina > 1 && <BotonEnlace variante="borde" href={rutaConFiltros(ruta, { ...filtros, pagina: filtros.pagina - 1 })}>Anterior</BotonEnlace>}
            <span className="text-sm text-gris">Página {filtros.pagina} de {paginas}</span>
            {filtros.pagina < paginas && <BotonEnlace variante="borde" href={rutaConFiltros(ruta, { ...filtros, pagina: filtros.pagina + 1 })}>Siguiente</BotonEnlace>}
          </nav>
        )}
      </div>
    </div>
  );
}

async function SinResultados({ filtros, ruta }: { filtros: Filtros; ruta: string }) {
  const { productos } = await buscar({ limite: 5, disponibles: true });
  return (
    <div className="space-y-8">
      <EstadoVacio icono={SearchX} titulo={filtros.q ? `Sin resultados para "${filtros.q}"` : "No hay productos con estos filtros"} accion={<BotonEnlace href={filtros.q ? "/categorias" : ruta} variante="negro">{filtros.q ? "Ver categorías" : "Quitar filtros"}</BotonEnlace>}>
        Prueba con otra palabra o con menos filtros.
      </EstadoVacio>
      <FilaProductos titulo="Quizás te interese" productos={productos} />
      <Link href="/ayuda" className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">Ver ayuda</Link>
    </div>
  );
}
