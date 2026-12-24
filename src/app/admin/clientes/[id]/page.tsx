import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { permitirAlRecibir } from "@/acciones/panel/pedidos";
import { Encabezado, Lista, Seccion } from "@/components/admin/campos";
import { EstadoPedido } from "@/components/admin/estado";
import { FormAccion } from "@/components/admin/formulario";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { dinero, fechaHora, telefono } from "@/lib/formato";
import { clienteSecreto, clienteSesion } from "@/lib/supabase/server";
import { esquemaId } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Cliente" };
export const instant = false;

export default async function Cliente({ params }: PageProps<"/admin/clientes/[id]">) {
  await exigirRol("admin");
  const { id } = await params;
  if (!esquemaId.safeParse(id).success) notFound();
  const db = await clienteSesion();
  const [perfil, pedidos, negocio, direcciones, cuenta] = await Promise.all([
    db.from("profiles").select("full_name, phone, cod_blocked, rejected_deliveries, created_at").eq("id", id).maybeSingle(),
    db.from("orders").select("number, status, total_cents, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("businesses").select("id, name").eq("user_id", id).maybeSingle(),
    db.from("addresses").select("id, label, street, house_number, sector, reference, municipalities(name)").eq("user_id", id),
    clienteSecreto().auth.admin.getUserById(id),
  ]);
  const p = perfil.data ?? notFound(), lista = leer(pedidos), validos = lista.filter((o) => !["cancelado", "devuelto", "pago_pendiente", "recibido"].includes(o.status));
  return (
    <div className="space-y-6">
      <Encabezado volver={{ href: "/admin/clientes", texto: "Clientes" }} titulo={p.full_name || "Sin nombre"} />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Seccion titulo="Datos">
          <div className="space-y-1 text-[15px]"><p className="break-all">{cuenta.data.user?.email}</p><p>{p.phone ? telefono(p.phone) : "Sin teléfono"}</p><p className="text-gris">Cliente desde {fechaHora(p.created_at)}</p><p>Compras confirmadas: <strong>{dinero(validos.reduce((s, o) => s + o.total_cents, 0))}</strong></p></div>
          {negocio.data && <Link href={`/admin/negocios/${negocio.data.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Negocio: {negocio.data.name}</Link>}
        </Seccion>
        <Seccion titulo="Pago al recibir">
          <p className="text-[15px]">Entregas rechazadas: <strong>{p.rejected_deliveries}</strong>. {p.cod_blocked ? "Ahora no puede pagar al recibir." : "Puede pagar al recibir."}</p>
          <FormAccion key={String(p.cod_blocked)} accion={permitirAlRecibir} variante="borde" boton={p.cod_blocked ? "Volver a permitirlo" : "Bloquear pago al recibir"} confirmar={p.cod_blocked ? "¿Permitir que pague al recibir otra vez?" : "¿Bloquear el pago al recibir a este cliente?"} ocultos={{ usuario: id, bloquear: p.cod_blocked ? "no" : "si" }} />
        </Seccion>
      </div>
      <Seccion titulo="Pedidos">
        {!lista.length ? <p className="text-gris">Aún no ha comprado.</p> : <Lista>{lista.map((o) => <li key={o.number}><Link href={`/admin/pedidos/${o.number}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-suave"><span className="flex flex-wrap items-center gap-2"><strong>{o.number}</strong><EstadoPedido estado={o.status} /></span><span className="text-[15px]">{dinero(o.total_cents)} <span className="text-sm text-gris">{fechaHora(o.created_at)}</span></span></Link></li>)}</Lista>}
      </Seccion>
      {leer(direcciones).length > 0 && <Seccion titulo="Direcciones"><ul className="space-y-3 text-[15px]">{direcciones.data!.map((d) => <li key={d.id}><strong>{d.label}</strong>: {d.street} {d.house_number}, {d.sector}, {d.municipalities?.name}. <span className="text-gris">{d.reference}</span></li>)}</ul></Seccion>}
    </div>
  );
}
