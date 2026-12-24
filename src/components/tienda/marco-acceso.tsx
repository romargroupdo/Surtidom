import type { ReactNode } from "react";
import { Simbolo } from "@/components/logo";

export function MarcoAcceso({ titulo, texto, children }: { titulo: string; texto?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md space-y-6 py-4 lg:py-8">
      <Simbolo className="size-14" />
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{titulo}</h1>
        {texto && <p className="mt-2 text-gris">{texto}</p>}
      </div>
      {children}
    </div>
  );
}
