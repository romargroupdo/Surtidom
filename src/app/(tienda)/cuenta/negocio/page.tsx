import type { Metadata } from "next";
import { Suspense } from "react";
import { solicitarNegocio } from "@/acciones/cuenta";
import { MarcoCuenta } from "@/components/tienda/marco-cuenta";
import { Aviso, EsqueletoPagina, Etiqueta, Tarjeta } from "@/components/ui/basicos";
import { Formulario } from "@/components/ui/formulario";
import { exigirUsuario } from "@/lib/auth";
import { telefono } from "@/lib/formato";

export const metadata: Metadata = { title: "Cuenta de negocio" };

const TIPOS = ["Colmado", "Tienda de celulares", "Tienda de tecnología", "Ferretería", "Supermercado", "Venta en línea", "Otro"];

export default function Negocio() {
  return <MarcoCuenta titulo="Cuenta de negocio"><Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense></MarcoCuenta>;
}
async function Contenido() {
  const u = await exigirUsuario("/cuenta/negocio");
  const n = u.negocio;

  if (n && (n.status === "aprobado" || n.status === "suspendido")) {
    const aprobado = n.status === "aprobado";
    return (
      <Tarjeta className="space-y-3">
        <Etiqueta tono={aprobado ? "exito" : "error"}>{aprobado ? "Aprobada" : "Suspendida"}</Etiqueta>
        <h2 className="text-xl font-bold">{n.name}</h2>
        <p className="text-gris">
          {aprobado ? "Verás los precios al por mayor en cada producto." : `Compras con precio al detalle. ${n.review_note ?? ""}`}
        </p>
      </Tarjeta>
    );
  }
  return (
    <div className="space-y-6">
      {!n && <p className="text-gris">Revisamos cada solicitud. Mientras tanto puedes comprar con precio al detalle.</p>}
      {n?.status === "pendiente" && <Aviso>Tu solicitud está en revisión. Mientras tanto compras con precio al detalle.</Aviso>}
      {n?.status === "rechazado" && <Aviso tipo="error">No aprobamos la solicitud. {n.review_note} Corrige los datos y envíala otra vez.</Aviso>}
      <Formulario
        accion={solicitarNegocio}
        boton={n?.status === "pendiente" ? "Actualizar datos" : "Enviar solicitud"}
        campos={[
          { nombre: "nombre", etiqueta: "Nombre del negocio", autoComplete: "organization", valor: n?.name, maxLength: 160 },
          { nombre: "documento", etiqueta: "RNC o cédula", inputMode: "numeric", valor: n?.tax_id },
          { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel-national", valor: telefono(n?.phone ?? u.telefono) },
          { nombre: "direccion", etiqueta: "Dirección", autoComplete: "street-address", valor: n?.address, maxLength: 300 },
          { nombre: "tipo", etiqueta: "Tipo de negocio", valor: n?.business_type, opciones: TIPOS.map((t) => ({ valor: t, texto: t })) },
        ]}
      />
    </div>
  );
}
