"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/basicos";

export function MenuPanel({ enlaces }: { enlaces: { href: string; titulo: string }[] }) {
  const ruta = usePathname();
  const activo = useRef<HTMLAnchorElement>(null);
  // Con llaves: los navegadores nuevos devuelven una promesa y React la tomaría como función de limpieza.
  useEffect(() => { activo.current?.scrollIntoView({ block: "nearest", inline: "center" }); }, [ruta]);
  return (
    <ul className="sin-barra flex gap-1 overflow-x-auto px-3 py-1 pb-3 lg:flex-col">
      {enlaces.map(({ href, titulo }) => {
        const es = href === "/admin" ? ruta === href : ruta === href || ruta.startsWith(`${href}/`);
        return (
          <li key={href} className="shrink-0">
            <Link ref={es ? activo : undefined} href={href} aria-current={es ? "page" : undefined}
              className={cx("inline-flex min-h-11 w-full items-center whitespace-nowrap rounded-full px-4 text-[15px] font-medium", es ? "bg-amarillo text-tinta" : "hover:bg-white/10")}>{titulo}</Link>
          </li>
        );
      })}
    </ul>
  );
}
