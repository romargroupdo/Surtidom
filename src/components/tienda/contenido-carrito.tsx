import { ShoppingBag } from "lucide-react";
import { EntregaCarrito } from "@/components/tienda/entrega-carrito";
import { LineaCarrito, QuitarRetirados } from "@/components/tienda/linea-carrito";
import { Totales } from "@/components/tienda/totales";
import { Aviso, Boton, BotonEnlace, EstadoVacio, Tarjeta } from "@/components/ui/basicos";
import { leerCarrito, verCarrito } from "@/lib/carrito";
import { cobertura, whatsappTienda } from "@/lib/catalogo";
import { dineroCorto } from "@/lib/formato";

export async function ContadorCarrito() {
  const n = (await leerCarrito()).reduce((s, i) => s + i.cantidad, 0);
  return n ? (
    <span data-testid="contador" className="absolute -right-1 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-tinta px-1 text-xs font-bold text-white lg:static lg:bg-amarillo lg:text-tinta">
      {n > 99 ? "99+" : n}<span className="sr-only"> {n === 1 ? "unidad" : "unidades"}</span>
    </span>
  ) : null;
}

/** El mismo carrito para la página y para el panel lateral de computadora. */
export async function ContenidoCarrito({ lateral }: { lateral?: boolean }) {
  const c = await verCarrito();
  if (!c) {
    return (
      <EstadoVacio icono={ShoppingBag} titulo="Tu carrito está vacío" accion={<BotonEnlace href="/categorias">Ver categorías</BotonEnlace>}>
        Agrega productos y aparecerán aquí.
      </EstadoVacio>
    );
  }
  const q = c.cotizacion;
  const sinCobertura = Boolean(c.municipio) && !q.zona && !q.sinTarifa;
  const avisos = (
    <>
      {c.retirados.length > 0 && (
        <Aviso tipo="error">
          {c.retirados.length === 1 ? "Un artículo ya no está a la venta." : `${c.retirados.length} artículos ya no están a la venta.`} <QuitarRetirados ids={c.retirados} />
        </Aviso>
      )}
      {q.faltaMayor > 0 && <Aviso>Te faltan <strong>{dineroCorto(q.faltaMayor)}</strong> para comprar con precio al por mayor. Por ahora ves el precio al detalle.</Aviso>}
    </>
  );
  const lineas = <ul className="divide-y divide-borde">{c.lineas.map((l) => <LineaCarrito key={l.id} linea={l} />)}</ul>;
  const continuar = c.listo && !(sinCobertura && !lateral)
    ? <BotonEnlace href="/pagar" className="w-full">Continuar al pago</BotonEnlace>
    : <Boton disabled className="w-full">Continuar al pago</Boton>;

  if (lateral) {
    return (
      <div className="space-y-4">
        {avisos}
        {lineas}
        <p className="flex justify-between border-t border-borde pt-4 text-lg font-bold"><span>Subtotal</span><span>{dineroCorto(q.subtotal)}</span></p>
        <div className="space-y-2">{continuar}<BotonEnlace href="/carrito" variante="borde" className="w-full">Ver carrito</BotonEnlace></div>
      </div>
    );
  }

  const [zonas, whatsapp] = await Promise.all([cobertura(), whatsappTienda()]);
  const gratis = q.zona?.gratisDesde ?? null;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start lg:gap-12">
      <section aria-label="Artículos" className="min-w-0 space-y-4">{avisos}{lineas}</section>
      <div className="space-y-5 lg:sticky lg:top-6">
        <EntregaCarrito cobertura={zonas} whatsapp={whatsapp} municipio={c.municipio} />
        {q.zona && gratis !== null && (
          <div>
            <p className="text-[15px]">{q.zona.gratis ? <strong className="text-exito">Tienes envío gratis.</strong> : <>Te faltan <strong>{dineroCorto(gratis - q.subtotal)}</strong> para el envío gratis.</>}</p>
            <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-suave"><div className="h-full rounded-full bg-exito" style={{ width: `${Math.min((q.subtotal / Math.max(gratis, 1)) * 100, 100)}%` }} /></div>
          </div>
        )}
        <Tarjeta className="space-y-4">
          <h2 className="text-lg font-bold">Resumen</h2>
          <Totales corto q={q} pendiente={!q.zona} />
          {sinCobertura && <p className="text-sm font-medium text-error">Elige un municipio con entrega para continuar.</p>}
          {continuar}
        </Tarjeta>
      </div>
    </div>
  );
}
