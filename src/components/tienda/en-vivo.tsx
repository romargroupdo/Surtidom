"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

/**
 * Escucha avisos vacíos del pedido y vuelve a pedir la página al servidor, que comprueba el permiso.
 * Por el canal nunca viajan datos. El cliente de Supabase se descarga aparte para no frenar la página.
 */
export function EnVivo({ pedidoId, alCambiar }: { pedidoId: string; alCambiar?: () => void }) {
  const router = useRouter();
  const actualizar = useEffectEvent(() => (alCambiar ? alCambiar() : router.refresh()));
  useEffect(() => {
    let cerrar = () => {}, vivo = true, espera: ReturnType<typeof setTimeout>;
    // Un cambio puede traer varios avisos seguidos: se atienden juntos.
    const avisar = () => { clearTimeout(espera); espera = setTimeout(() => actualizar(), 300); };
    void import("@supabase/supabase-js").then(({ createClient }) => {
      if (!vivo) return;
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      const canal = db.channel(`pedido:${pedidoId}`).on("broadcast", { event: "cambio" }, avisar)
        .subscribe((estado) => { if (estado === "SUBSCRIBED") avisar(); }); // lo que cambió antes de conectar, o durante un corte
      cerrar = () => void db.removeChannel(canal);
    }, () => {}); // sin conexión la página sigue sirviendo; se actualiza al volver
    const volver = () => { if (document.visibilityState === "visible") avisar(); };
    document.addEventListener("visibilitychange", volver);
    return () => { vivo = false; clearTimeout(espera); cerrar(); document.removeEventListener("visibilitychange", volver); };
  }, [pedidoId]);
  return null;
}
