import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MenuPanel } from "@/components/admin/menu";
import { Logo } from "@/components/logo";
import { exigirRol } from "@/lib/auth";
import { SECCIONES } from "@/lib/panel";

export const metadata: Metadata = { title: { default: "Panel", template: "%s | Panel surtidom" }, robots: { index: false } };
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { rol } = await exigirRol("admin", "almacen");
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="sobre-negro bg-tinta text-white lg:w-64 lg:shrink-0 print:hidden">
        <div className="flex items-center justify-between gap-4 p-4 lg:p-6">
          <Link href="/admin" aria-label="Panel, resumen" className="rounded-xl"><Logo claro /></Link>
          <Link href="/" aria-label="Ir a la tienda" className="grid size-11 place-items-center rounded-full hover:bg-white/10"><ArrowLeft aria-hidden className="size-5" /></Link>
        </div>
        <nav aria-label="Panel">
          <MenuPanel enlaces={[{ href: "/admin", titulo: "Resumen" }, ...SECCIONES.filter((s) => s.roles.includes(rol)).map((s) => ({ href: `/admin/${s.slug}`, titulo: s.titulo }))]} />
        </nav>
      </aside>
      <main id="contenido" className="min-w-0 flex-1 p-4 pb-16 lg:p-10 print:p-0">{children}</main>
    </div>
  );
}
