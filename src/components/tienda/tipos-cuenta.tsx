import Link from "next/link";
import { Store, UserRound } from "lucide-react";
import { cx } from "@/components/ui/basicos";

export type TipoCuenta = "personal" | "empresa";
const TIPOS = [
  { tipo: "personal", icono: UserRound, titulo: "Para mí", detalle: "Compra con precio al detalle" },
  { tipo: "empresa", icono: Store, titulo: "Para mi empresa", detalle: "Solicita precios al por mayor" },
] as const;

/** Las dos formas de registrarse. `actual` marca la elegida. */
export function TiposCuenta({ volver, actual }: { volver: string; actual?: TipoCuenta }) {
  return (
    <nav aria-label="Tipo de cuenta">
      <ul className="grid grid-cols-2 gap-3">
        {TIPOS.map(({ tipo, icono: Icono, titulo, detalle }) => (
          <li key={tipo}>
            <Link
              href={`/crear-cuenta?${new URLSearchParams({ ...(tipo === "empresa" && { tipo }), volver })}`}
              aria-current={actual === tipo ? "page" : undefined}
              className={cx("block h-full rounded-tarjeta border p-4", actual === tipo ? "border-tinta bg-amarillo" : "border-campo bg-white hover:bg-suave")}
            >
              <Icono aria-hidden className="size-6" />
              <span className="mt-3 block font-semibold">{titulo}</span>
              <span className={cx("mt-0.5 block text-sm", actual === tipo ? "text-tinta" : "text-gris")}>{detalle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
