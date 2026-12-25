import { dinero } from "@/lib/formato";
import { gananciaDe } from "@/lib/ganancia";

/** Lo que queda por unidad, para la ayuda de un campo de precio. */
export function Ganas({ costo, precio, itbis }: { costo: string; precio: string; itbis: string }) {
  const g = gananciaDe(costo, precio, itbis);
  if (!g) return null;
  return g.centavos < 0 ? <span className="font-medium text-error">Pierdes {dinero(-g.centavos)} por unidad.</span> : <>Ganas {dinero(g.centavos)} por unidad, sin contar el ITBIS.</>;
}
