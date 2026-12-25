import type { Metadata } from "next";
import Link from "next/link";
import { Boxes } from "lucide-react";
import { fijarMinimo, moverExistencia } from "@/acciones/panel/inventario";
import { Buscar, Encabezado, Entrada, Paginas, Pildoras, Selector } from "@/components/admin/campos";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { FormAccion } from "@/components/admin/formulario";
import { BotonEnlace, cx, EstadoVacio, Etiqueta, Tarjeta } from "@/components/ui/basicos";
import { MINIMOS, MOTIVOS_AJUSTE } from "@/lib/opciones";
import { almacenes, leer, PAGINA, pagina, uno } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inventario" };
export const instant = false;
type Nivel = { on_hand: number; reserved: number; min: number };

export default async function Inventario({ searchParams }: PageProps<"/admin/inventario">) {
  const u = await exigirRol("admin", "almacen");
  const s = await searchParams, q = uno(s.q), bajo = s.bajo === "1", n = pagina(s.pagina), db = await clienteSesion();
  const [r, todos, yo] = await Promise.all([
    db.rpc("inventory_search", { p_text: q, p_low: bajo, p_limit: PAGINA, p_offset: (n - 1) * PAGINA }), almacenes(),
    db.from("staff_members").select("warehouse_id").eq("user_id", u.id).maybeSingle(),
  ]);
  const filas = leer(r);
  const mueve = (id: string) => u.rol === "admin" || !yo.data?.warehouse_id || yo.data.warehouse_id === id;
  return (
    <div className="space-y-5">
      <Encabezado titulo="Inventario"><BotonEnlace variante="borde" href="/admin/inventario/traslados">Traslados</BotonEnlace><BotonEnlace variante="borde" href="/admin/inventario/historial">Historial</BotonEnlace></Encabezado>
      <Buscar base="/admin/inventario" valor={q} etiqueta="Nombre, SKU o código de barras" otros={{ bajo: bajo ? "1" : "" }} />
      <Pildoras etiqueta="Ver" base="/admin/inventario" clave="bajo" valor={bajo ? "1" : ""} opciones={[["", "Todo"], ["1", "Por agotarse"]]} otros={{ q }} />
      {!filas.length && <EstadoVacio icono={Boxes} titulo={bajo ? "Nada por agotarse" : "No encontramos artículos"}>{bajo && "Solo aparecen los artículos con un mínimo definido."}</EstadoVacio>}
      <ul className="grid gap-4 xl:grid-cols-2">
        {filas.map((v) => {
          const niveles = v.levels as unknown as Record<string, Nivel>;
          const propios = todos.filter((a) => mueve(a.id));
          return (
            <li key={v.variant_id} className="min-w-0"><Tarjeta className="space-y-4">
              <div>
                <h2 className="font-bold">{v.product}{v.variant !== "Única" && `, ${v.variant}`}</h2>
                <p className="break-all text-sm text-gris">{v.sku}{v.barcode && `. Código ${v.barcode}`} {v.is_example && <Etiqueta tono="amarillo">EJEMPLO</Etiqueta>}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {todos.map((a) => {
                  const x = niveles[a.id] ?? { on_hand: 0, reserved: 0, min: 0 }, libre = x.on_hand - x.reserved, poco = x.min > 0 && libre <= x.min;
                  return (
                    <div key={a.id} className={cx("rounded-2xl p-3", poco ? "bg-error/5" : "bg-suave")}>
                      <p className="text-sm">{a.name}</p>
                      <p className={cx("font-titulo text-2xl font-bold", poco && "text-error")}>{libre}</p>
                      <p className="text-sm text-gris">disponibles. {x.on_hand} en total, {x.reserved} apartadas{x.min > 0 && `. Mínimo ${x.min}`}</p>
                    </div>
                  );
                })}
              </div>
              {propios.length > 0 && (
                <div className="flex flex-wrap gap-x-6">
                  <details className="w-full"><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">Entrada o ajuste</summary>
                    <FormAccion className="pt-3" accion={moverExistencia} boton="Guardar movimiento" variante="negro" limpiar ocultos={{ variante: v.variant_id }}>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Selector name="almacen" etiqueta="Almacén">{propios.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Selector>
                        <Selector name="tipo" etiqueta="Movimiento"><option value="entrada">Entrada de mercancía</option><option value="sumar">Ajuste: sumar</option><option value="restar">Ajuste: restar</option></Selector>
                        <Entrada name="cantidad" etiqueta="Cantidad" inputMode="numeric" /><EntradaLista opciones={MOTIVOS_AJUSTE} name="motivo" etiqueta="Motivo" maxLength={200} ayuda="Obligatorio en los ajustes." />
                      </div>
                    </FormAccion>
                  </details>
                  <details className="w-full"><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">Aviso de mínimo</summary>
                    <FormAccion className="pt-3" accion={fijarMinimo} boton="Guardar mínimo" variante="borde" ocultos={{ variante: v.variant_id }}>
                      <div className="grid gap-4 sm:grid-cols-2"><Selector name="almacen" etiqueta="Almacén">{propios.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Selector><EntradaLista opciones={MINIMOS} name="minimo" etiqueta="Avisar desde" inputMode="numeric" ayuda="Usa 0 para no avisar." /></div>
                    </FormAccion>
                  </details>
                  <Link href={`/admin/inventario/historial?articulo=${v.variant_id}`} className="inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">Ver historial</Link>
                </div>
              )}
            </Tarjeta></li>
          );
        })}
      </ul>
      <Paginas base="/admin/inventario" pagina={n} total={Number(filas[0]?.total ?? 0)} por={PAGINA} otros={{ q, bajo: bajo ? "1" : "" }} />
    </div>
  );
}
