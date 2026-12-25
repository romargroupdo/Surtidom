"use client";

import { useEffect, useRef, useState } from "react";
import { articulosConPrecio } from "@/acciones/panel/ajustes";
import { Entrada } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { Ganas } from "@/components/admin/ganas";
import { conGanancia, conPrecio, type Margen } from "@/lib/ganancia";
import { GANANCIAS } from "@/lib/opciones";

type Articulo = Awaited<ReturnType<typeof articulosConPrecio>>[number];
const VACIO: Margen = { precio: "", ganancia: "", manda: "precio" };
/** Artículo, ganancia y precio negociado. Va dentro de un FormAccion. */
export function PrecioEspecial() {
  const [sku, setSku] = useState(""), [a, setA] = useState<Articulo>(), [m, setM] = useState(VACIO);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = caja.current?.closest("form");
    const limpiar = () => { setSku(""); setA(undefined); setM(VACIO); };
    f?.addEventListener("reset", limpiar);
    return () => f?.removeEventListener("reset", limpiar);
  }, []);
  const costo = a?.costo ?? "", itbis = a?.itbis ?? "";
  return (
    <div ref={caja} className="contents">
      <EntradaLista name="sku" etiqueta="SKU de la variante" maxLength={60} buscar={articulosConPrecio} value={sku} className="sm:col-span-2"
        onChange={(e) => { setSku(e.target.value); setA(undefined); }} alElegir={(o) => { setA(o); setM((x) => (x.precio ? conPrecio(x.precio, o.costo, o.itbis) : x)); }}
        ayuda={a ? <>{a.nombre}. Detalle RD$ {a.precio}{a.costo ? `, costo RD$ ${a.costo}` : ". No tiene costo registrado, así que no se puede calcular la ganancia"}.</> : "Escribe el nombre o el SKU y elige el artículo."} />
      <EntradaLista etiqueta="Ganancia (%)" inputMode="decimal" opciones={GANANCIAS} value={m.ganancia} disabled={!costo} onChange={(e) => setM((x) => conGanancia(e.target.value, x, costo, itbis))} ayuda="Sobre el costo. Calcula el precio." />
      <Entrada name="precio" etiqueta="Precio especial (RD$)" inputMode="decimal" value={m.precio} onChange={(e) => setM(conPrecio(e.target.value, costo, itbis))} ayuda={<Ganas costo={costo} precio={m.precio} itbis={itbis} />} />
    </div>
  );
}
