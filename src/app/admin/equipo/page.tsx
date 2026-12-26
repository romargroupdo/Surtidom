import type { Metadata } from "next";
import { agregarEquipo, cambiarEquipo } from "@/acciones/panel/ajustes";
import { Casilla, Columnas, Encabezado, Entrada, Seccion, Selector } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { almacenes, leer, nombres } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipo y roles" };
export const instant = false;
const ROLES = { admin: "Administrador", almacen: "Encargado de almacén", repartidor: "Repartidor" };

export default async function Equipo() {
  const yo = await exigirRol("admin");
  const [filas, bodegas] = await Promise.all([(await clienteSesion()).from("staff_members").select("user_id, role, warehouse_id, is_active").order("created_at").then(leer), almacenes()]);
  const quien = await nombres(filas.map((f) => f.user_id)), auth = clienteSecreto().auth.admin;
  const correos = new Map(await Promise.all(filas.map(async (f) => [f.user_id, (await auth.getUserById(f.user_id)).data.user?.email ?? ""] as const)));
  const campos = (rol = "repartidor", almacen: string | null = null) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <Selector name="rol" etiqueta="Rol" defaultValue={rol}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selector>
      <Selector name="almacen" etiqueta="Almacén" defaultValue={almacen ?? ""} ayuda="Solo para encargados. Limita dónde mueve existencia."><option value="">Todos</option>{bodegas.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Selector>
    </div>
  );
  return (
    <div className="space-y-6">
      <Encabezado titulo="Equipo y roles" />
      <Columnas>
      <Seccion titulo="Agregar a alguien">
        <p className="text-[15px] text-gris">Primero debe crear su cuenta en la tienda. Un administrador ve costos, ganancias y todos los datos de clientes.</p>
        <FormAccion key={filas.length} accion={agregarEquipo} boton="Agregar al equipo" confirmar="Tendrá acceso desde este momento. ¿Continuar?"><Entrada name="correo" etiqueta="Correo de su cuenta" type="email" />{campos()}</FormAccion>
      </Seccion>
      {filas.map((f) => (
        <Seccion key={f.user_id} titulo={`${quien.get(f.user_id) ?? "Sin nombre"}${f.user_id === yo.id ? " (tú)" : ""}`}>
          <p className="break-all text-[15px] text-gris">{correos.get(f.user_id)}</p>
          <FormAccion accion={cambiarEquipo} boton="Guardar acceso" variante="borde" ocultos={{ persona: f.user_id }}>{campos(f.role, f.warehouse_id)}<Casilla name="activo" etiqueta="Tiene acceso" defaultChecked={f.is_active} /></FormAccion>
        </Seccion>
      ))}
      </Columnas>
    </div>
  );
}
