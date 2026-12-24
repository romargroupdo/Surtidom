"use client";

import { Printer } from "lucide-react";
import { Boton } from "@/components/ui/basicos";

export const BotonImprimir = () => <Boton onClick={() => window.print()}><Printer aria-hidden className="size-5" /> Imprimir</Boton>;
