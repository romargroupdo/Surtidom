"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { marcarFavorito } from "@/acciones/favoritos";
import { cx } from "@/components/ui/basicos";
import { useActiva } from "@/components/ui/enviar";

export function Corazon({ id, nombre, activo, className }: { id: string; nombre: string; activo: boolean; className?: string }) {
  const router = useRouter();
  const activa = useActiva();
  const [optimista, setOptimista] = useOptimistic(activo);
  const [pendiente, iniciar] = useTransition();
  const [fallo, setFallo] = useState(false);

  const cambiar = () =>
    iniciar(async () => {
      setFallo(false);
      setOptimista(!activo);
      const r = await marcarFavorito(id, !activo);
      if (r === "entrar") router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
      setFallo(r === "error");
    });

  return (
    <>
      <button
        type="button"
        onClick={cambiar}
        disabled={pendiente || !activa}
        aria-pressed={optimista}
        aria-label={`${nombre}: favorito`}
        className={cx("grid size-11 place-items-center rounded-full hover:bg-white", className)}
      >
        <Heart aria-hidden className={cx("size-5", optimista && "fill-amarillo")} />
      </button>
      {fallo && <span role="alert" className="sr-only">No pudimos guardar el favorito.</span>}
    </>
  );
}
