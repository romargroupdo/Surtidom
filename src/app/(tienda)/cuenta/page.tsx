import type { Metadata } from "next";
import { Suspense } from "react";
import { Bike, CircleHelp, Heart, KeyRound, LayoutDashboard, LogOut, MapPin, Store, UserRound } from "lucide-react";
import { salir } from "@/acciones/acceso";
import { Boton, EsqueletoPagina, FilaEnlace, Tarjeta } from "@/components/ui/basicos";
import { InstalarApp } from "@/components/tienda/instalar";
import { exigirUsuario } from "@/lib/auth";

export const metadata: Metadata = { title: "Cuenta" };

const ESTADO = {
  pendiente: "Solicitud en revisión",
  aprobado: "Aprobada: precios al por mayor activos",
  rechazado: "Solicitud no aprobada",
  suspendido: "Cuenta de negocio suspendida",
};

export default function Cuenta() {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<EsqueletoPagina />}><Contenido /></Suspense>
    </div>
  );
}
async function Contenido() {
  const u = await exigirUsuario();
  const lista = "divide-y divide-borde overflow-hidden p-0! sm:p-0!";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{u.nombre || "Tu cuenta"}</h1>
        <p className="mt-1 break-all text-gris">{u.correo}</p>
      </div>
      {u.rol && (
        <Tarjeta className={lista}>
          {u.rol === "repartidor"
            ? <FilaEnlace href="/reparto" icono={Bike} titulo="Mis entregas" />
            : <FilaEnlace href="/admin" icono={LayoutDashboard} titulo="Panel de administración" />}
          {u.rol === "admin" && <FilaEnlace href="/reparto" icono={Bike} titulo="Entregas asignadas a mí" />}
        </Tarjeta>
      )}
      <Tarjeta className={lista}>
        <FilaEnlace href="/cuenta/favoritos" icono={Heart} titulo="Favoritos" />
        <FilaEnlace href="/cuenta/perfil" icono={UserRound} titulo="Datos personales" detalle="Nombre y teléfono" />
        <FilaEnlace href="/cuenta/direcciones" icono={MapPin} titulo="Direcciones" />
        <FilaEnlace href="/cuenta/negocio" icono={Store} titulo="Cuenta de negocio" detalle={u.negocio ? ESTADO[u.negocio.status] : "Solicita precios al por mayor"} />
        <FilaEnlace href="/cuenta/clave" icono={KeyRound} titulo="Cambiar contraseña" />
        <FilaEnlace href="/ayuda" icono={CircleHelp} titulo="Ayuda" />
      </Tarjeta>
      <InstalarApp />
      <form action={salir}>
        <Boton variante="borde" className="w-full"><LogOut aria-hidden className="size-5" /> Salir</Boton>
      </form>
    </div>
  );
}
