import type { Metadata } from "next";
import Link from "next/link";
import { guardarMetodo } from "@/acciones/panel/ajustes";
import { Casilla, Columnas, Encabezado, Entrada, Seccion } from "@/components/admin/campos";
import { FormAccion } from "@/components/admin/formulario";
import { leer } from "@/lib/admin";
import { exigirRol } from "@/lib/auth";
import { clienteSesion } from "@/lib/supabase/server";
import { paraCampoPesos } from "@/lib/validacion-panel";

export const metadata: Metadata = { title: "Métodos de pago" };
export const instant = false;

export default async function Metodos() {
  await exigirRol("admin");
  const filas = leer(await (await clienteSesion()).from("payment_methods").select("*").order("sort_order"));
  return (
    <div className="space-y-6">
      <Encabezado titulo="Métodos de pago" />
      <Columnas className="2xl:grid-cols-3">
      {filas.map((m) => (
        <Seccion key={m.code} titulo={m.name}>
          {m.is_configured ? (
            <FormAccion accion={guardarMetodo} boton="Guardar" variante="borde" ocultos={{ codigo: m.code }}>
              <Entrada name="descripcion" etiqueta="Texto para el cliente" defaultValue={m.description} maxLength={160} />
              <Entrada name="maximo" etiqueta="Monto máximo (opcional)" inputMode="decimal" defaultValue={paraCampoPesos(m.max_amount_cents)} />
              <Casilla name="activo" etiqueta="Disponible al pagar" defaultChecked={m.is_active} />
              {m.code === "transferencia" && <Link href="/admin/configuracion" className="flex min-h-11 w-fit items-center text-[15px] underline underline-offset-4">Editar cuentas bancarias</Link>}
              {m.code === "contra_entrega" && <p className="text-sm text-gris">Además, cada zona decide si lo acepta.</p>}
            </FormAccion>
          ) : <p className="text-[15px] text-gris">Falta conectar Azul o CardNET. No se muestra a los clientes hasta entonces.</p>}
        </Seccion>
      ))}
      </Columnas>
    </div>
  );
}
