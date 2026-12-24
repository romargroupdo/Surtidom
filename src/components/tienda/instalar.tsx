"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Boton, Tarjeta } from "@/components/ui/basicos";

type Invitacion = Event & { prompt: () => Promise<void> };
let invitacion: Invitacion | null = null;
const oyentes = new Set<() => void>();
const poner = (e: Invitacion | null) => { invitacion = e; oyentes.forEach((f) => f()); };
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

/** Va en la raíz: el navegador ofrece instalar una sola vez, a menudo antes de abrir Cuenta. */
export function RegistroApp() {
  useEffect(() => {
    const guardar = (e: Event) => { e.preventDefault(); poner(e as Invitacion); };
    const lista = () => poner(null);
    window.addEventListener("beforeinstallprompt", guardar);
    window.addEventListener("appinstalled", lista);
    // En desarrollo estorbaría: guardaría respuestas viejas entre cambios.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch((e) => console.warn("La app sin conexión no está disponible", e));
    }
    return () => { window.removeEventListener("beforeinstallprompt", guardar); window.removeEventListener("appinstalled", lista); };
  }, []);
  return null;
}

const instalada = () => window.matchMedia("(display-mode: standalone)").matches;
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const nunca = () => () => {};

/** Solo aparece si este aparato puede instalar la app y todavía no lo ha hecho. */
export function InstalarApp() {
  const lista = useSyncExternalStore(suscribir, () => invitacion, () => null);
  const iphone = useSyncExternalStore(nunca, () => esIphone() && !instalada(), () => false);
  const [pidiendo, setPidiendo] = useState(false);
  if (!lista && !iphone) return null;
  return (
    <Tarjeta className="space-y-3">
      <h2 className="text-lg font-bold">Instala surtidom</h2>
      {lista ? (
        <>
          <p className="text-[15px] text-gris">Ábrela desde tu pantalla de inicio, sin buscarla en el navegador.</p>
          <Boton variante="negro" disabled={pidiendo} onClick={async () => { setPidiendo(true); try { await lista.prompt(); } finally { setPidiendo(false); poner(null); } }}><Download aria-hidden className="size-5" /> Instalar</Boton>
        </>
      ) : <p className="text-[15px]">En Safari, toca Compartir y luego &quot;Agregar a inicio&quot;.</p>}
    </Tarjeta>
  );
}
