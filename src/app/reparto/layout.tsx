import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { exigirRol } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Mis entregas", template: "%s | Reparto" }, robots: { index: false } };
export const instant = false;

export default async function RepartoLayout({ children }: LayoutProps<"/reparto">) {
  await exigirRol("repartidor", "admin");
  return (
    <main id="contenido" className="mx-auto w-full max-w-xl space-y-6 p-4 pb-12">
      <Link href="/reparto" aria-label="Mis entregas" className="inline-block rounded-xl"><Logo /></Link>
      {children}
    </main>
  );
}
