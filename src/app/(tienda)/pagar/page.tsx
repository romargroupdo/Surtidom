import type { Metadata } from "next";
import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { ShoppingBag } from "lucide-react";
import { Pagar } from "@/components/tienda/pagar";
import { Aviso, BotonEnlace, EsqueletoPagina, EstadoVacio } from "@/components/ui/basicos";
import { usuarioActual } from "@/lib/auth";
import { municipioElegido, verCarrito } from "@/lib/carrito";
import { cobertura, metodosPago, whatsappTienda } from "@/lib/catalogo";
import { contactoDe } from "@/lib/contacto";
import { misDirecciones } from "@/lib/direcciones";
import { telefono } from "@/lib/formato";
import { ajustesTienda } from "@/lib/juyendo";
import { metodoListo } from "@/lib/pagos";

export const metadata: Metadata = { title: "Pagar", robots: { index: false } };

export default function PaginaPagar() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Finalizar compra</h1>
      <Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense>
    </div>
  );
}
async function Contenido() {
  const [u, c] = await Promise.all([usuarioActual(), verCarrito()]);
  if (!c) return <EstadoVacio icono={ShoppingBag} titulo="Tu carrito está vacío" accion={<BotonEnlace href="/categorias">Ver categorías</BotonEnlace>} />;
  if (!c.listo) {
    return <div className="space-y-4"><Aviso tipo="error">Hay artículos que necesitan un ajuste antes de pagar.</Aviso><BotonEnlace href="/carrito">Volver al carrito</BotonEnlace></div>;
  }
  const [zonas, whatsapp, metodos, municipio, direcciones, juyendo] = await Promise.all([
    cobertura(), whatsappTienda(), metodosPago(), municipioElegido(), u ? misDirecciones(u.id) : [], ajustesTienda(),
  ]);
  const contacto = u ? await contactoDe(u, direcciones) : { nombre: "", telefono: "" };
  return (
    <Pagar
      // Otra persona, otra compra: al entrar desde aquí la pantalla empieza de nuevo con los datos de la cuenta.
      key={u?.id ?? "invitado"}
      clave={randomUUID()}
      conCuenta={Boolean(u)}
      contacto={{ nombre: contacto.nombre, telefono: telefono(contacto.telefono) }}
      perfilIncompleto={Boolean(u && !(u.nombre && u.telefono))}
      negocio={u?.negocio ? { documento: u.negocio.tax_id, razon: u.negocio.name } : null}
      direcciones={direcciones}
      municipio={municipio}
      cobertura={zonas}
      juyendo={juyendo !== null}
      whatsapp={whatsapp}
      metodos={metodos.filter((m) => metodoListo(m.code)).map((m) => ({ codigo: m.code, nombre: m.name, descripcion: m.description }))}
      lineas={c.lineas}
      inicial={{ ...c.cotizacion, zona: null, envio: 0, recargoPeso: 0, total: c.cotizacion.subtotal }}
    />
  );
}
