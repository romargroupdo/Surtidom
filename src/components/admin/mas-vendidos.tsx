"use client";

import { useState } from "react";
import { Alternar, Barras } from "@/components/admin/barras";
import { dinero } from "@/lib/formato";
import type { Tablero } from "@/lib/tablero";

type Orden = "unidades" | "total" | "margen";
const cuantas = (n: number) => `${n} ${n === 1 ? "unidad" : "unidades"}`;
export function MasVendidos({ productos }: { productos: Tablero["productos"] }) {
  const [orden, setOrden] = useState<Orden>("unidades");
  const filas = productos.toSorted((a, b) => b[orden] - a[orden] || b.total - a.total).slice(0, 8);
  return (
    <div className="space-y-5">
      <Alternar etiqueta="Ordenar productos por" valor={orden} opciones={[["unidades", "Unidades"], ["total", "Venta"], ["margen", "Margen"]]} alCambiar={setOrden} />
      <Barras numeradas filas={filas.map((p) => ({
        clave: p.sku, nombre: p.variante === "Única" ? p.producto : `${p.producto}, ${p.variante}`, valor: p[orden], texto: orden === "unidades" ? cuantas(p.unidades) : dinero(p[orden]),
        detalle: <>{orden === "unidades" ? `Venta ${dinero(p.total)}` : cuantas(p.unidades)}{p.sin_costo && <span className="font-medium text-error">, falta el costo</span>}</>,
      }))} />
      {orden === "margen" && <p className="text-sm text-gris">Venta sin ITBIS menos costo, antes de envíos y comisiones.</p>}
    </div>
  );
}
