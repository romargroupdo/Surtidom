"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { guardarCuentas } from "@/acciones/panel/ajustes";
import { EntradaLista } from "@/components/admin/entrada-lista";
import { Aviso, Boton } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { BANCOS, TIPOS_CUENTA } from "@/lib/opciones";

type Cuenta = { banco: string; tipo: string; numero: string; titular: string };
const VACIA: Cuenta = { banco: "", tipo: "", numero: "", titular: "" };
export function EditorCuentas({ inicial }: { inicial: Cuenta[] }) {
  const [lista, setLista] = useState(inicial.length ? inicial : [VACIA]);
  const [estado, setEstado] = useState<{ ok?: boolean; mensaje?: string }>({});
  const [pendiente, iniciar] = useTransition();
  return (
    <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); iniciar(async () => { await guardarCuentas(lista).then(setEstado, () => setEstado({ mensaje: "No hubo conexión. Prueba otra vez." })); }); }}>
      {lista.map((c, i) => (
        <fieldset key={i} className="space-y-3 rounded-2xl border border-borde p-4"><legend className="px-1 font-semibold">Cuenta {i + 1}</legend>
          <div className="grid gap-4 sm:grid-cols-2">{([["banco", "Banco"], ["tipo", "Tipo de cuenta"], ["numero", "Número"], ["titular", "Titular"]] as const).map(([k, t]) => <EntradaLista key={k} opciones={k === "banco" ? BANCOS : k === "tipo" ? TIPOS_CUENTA : []} etiqueta={t} value={c[k]} onChange={(e) => setLista(lista.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />)}</div>
          {lista.length > 1 && <Boton type="button" variante="texto" onClick={() => setLista(lista.filter((_, j) => j !== i))}>Quitar cuenta</Boton>}
        </fieldset>
      ))}
      {estado.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <div className="flex flex-wrap gap-2"><BotonEnviar disabled={pendiente}>{pendiente && <LoaderCircle aria-hidden className="size-5 animate-spin" />}Guardar cuentas</BotonEnviar>{lista.length < 5 && <Boton type="button" variante="borde" onClick={() => setLista([...lista, VACIA])}>Agregar otra</Boton>}</div>
    </form>
  );
}
