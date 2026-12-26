import type { Metadata } from "next";
import { Columnas, Encabezado, Seccion } from "@/components/admin/campos";
import { ImportarCsv } from "@/components/admin/importar-csv";
import { almacenes, leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { aCsv, COLUMNAS } from "@/lib/csv";
import { clienteSesion } from "@/lib/supabase/server";
import { aSlug } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Importar productos" };
export const instant = false;

export default async function Importar() {
  await exigirRol("admin");
  const [bodegas, cats] = await Promise.all([almacenes(), (await clienteSesion()).from("categories").select("name").order("sort_order")]);
  const existencias = bodegas.map((b) => `existencia_${aSlug(b.name).replaceAll("-", "_")}`), nombres = leer(cats).map((c) => c.name);
  const fila = (variante: string, sku: string) => ["EJEMPLO Cable USB-C", nombres[0] ?? "", "", "Texto de ejemplo", "30 días", variante, sku, "", "250.00", "85.00", "", 40, 18, 6, "", 6, "180.00", 24, "150.00", 100, "135.00", "no", ...existencias.map(() => 10)];
  const plantilla = aCsv([[...COLUMNAS, ...existencias], fila("1 metro", "EJEMPLO-1M"), fila("2 metros", "EJEMPLO-2M")]);
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/productos", texto: "Productos" }} titulo="Importar CSV" />
      <Columnas>
      <Seccion titulo="1. Prepara el archivo">
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(plantilla)}`} download="plantilla-surtidom.csv" className="inline-flex min-h-12 items-center rounded-full border border-campo px-6 font-semibold hover:bg-suave">Descargar plantilla</a>
        <ul className="list-disc space-y-2 pl-5 text-[15px]">
          <li>Cada fila es una variante. Repite el nombre del producto para agrupar las suyas.</li>
          <li>Obligatorias: producto, categoria, sku y precio. Categorías: {nombres.join(", ")}.</li>
          <li>Si el producto ya existe, se actualiza. Lo que dejes vacío se queda como estaba.</li>
          <li>La existencia solo se usa con variantes nuevas; repetir el archivo no la duplica.</li>
          <li>Los productos nuevos quedan ocultos hasta que escribas &quot;si&quot; en activo. Las fotos se suben desde cada producto.</li>
        </ul>
      </Seccion>
      <Seccion titulo="2. Revisa e importa"><ImportarCsv /></Seccion>
      </Columnas>
    </div>
  );
}
