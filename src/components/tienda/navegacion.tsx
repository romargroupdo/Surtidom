"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { House, LayoutGrid, Package, ShoppingBag, User, WifiOff } from "lucide-react";
import { cx } from "@/components/ui/basicos";

const ENLACES = [
  { href: "/", texto: "Inicio", icono: House },
  { href: "/categorias", texto: "Categorías", icono: LayoutGrid },
  { href: "/pedidos", texto: "Pedidos", icono: Package },
  { href: "/carrito", texto: "Carrito", icono: ShoppingBag },
  { href: "/cuenta", texto: "Cuenta", icono: User },
];
const activo = (ruta: string, href: string) => (href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(`${href}/`));

export function BarraInferiorActiva({ contador }: { contador: ReactNode }) {
  return <BarraInferior ruta={usePathname()} contador={contador} />;
}
export function BarraInferior({ ruta = "", contador }: { ruta?: string; contador?: ReactNode }) {
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-borde bg-white pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:hidden">
      <ul className="mx-auto flex max-w-xl px-3">
        {ENLACES.map(({ href, texto, icono: Icono }) => {
          const esActivo = activo(ruta, href);
          return (
            <li key={href} className="flex-auto">
              <Link href={href} aria-current={esActivo ? "page" : undefined} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-sm font-medium focus-visible:-outline-offset-2">
                <span className={cx("relative grid h-7 w-12 place-items-center rounded-full transition-colors", esActivo && "bg-amarillo")}>
                  <Icono aria-hidden className="size-5" />
                  {href === "/carrito" && contador}
                </span>
                <span className={cx(!esActivo && "text-gris")}>{texto}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const suscribir = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};
export function AvisoConexion() {
  const enLinea = useSyncExternalStore(suscribir, () => navigator.onLine, () => true);
  return (
    <div role="status">
      {!enLinea && (
        <p className="flex items-center justify-center gap-2 bg-tinta px-4 py-2 text-sm text-white">
          <WifiOff aria-hidden className="size-4" /> Sin conexión. Revisa tu internet.
        </p>
      )}
    </div>
  );
}
