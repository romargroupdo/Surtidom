"use client";

import { useTransition } from "react";
import { elegirMunicipio } from "@/acciones/carrito";
import { EntregaEstimada } from "@/components/tienda/entrega-estimada";
import type { Cobertura } from "@/lib/catalogo";

export function EntregaCarrito({ cobertura, whatsapp, municipio }: { cobertura: Cobertura; whatsapp: string | null; municipio: string }) {
  const [, iniciar] = useTransition();
  return <EntregaEstimada cobertura={cobertura} whatsapp={whatsapp} inicial={municipio} alElegir={(c) => iniciar(() => elegirMunicipio(c))} />;
}
