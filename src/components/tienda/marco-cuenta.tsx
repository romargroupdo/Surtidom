import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function MarcoCuenta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/cuenta" aria-label="Volver a la cuenta" className="grid size-11 shrink-0 place-items-center rounded-full bg-suave hover:bg-borde">
          <ArrowLeft aria-hidden className="size-5" />
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
      </div>
      {children}
    </div>
  );
}
