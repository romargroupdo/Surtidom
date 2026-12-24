import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import { RegistroApp } from "@/components/tienda/instalar";
import { AvisoConexion } from "@/components/tienda/navegacion";
import { SITIO } from "@/lib/sitio";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  openGraph: { siteName: "surtidom", locale: "es_DO", type: "website" },
  title: { default: "surtidom", template: "%s | surtidom" },
  description: "Accesorios de tecnología al detalle y al por mayor, con entrega en República Dominicana.",
  applicationName: "surtidom",
  appleWebApp: { title: "surtidom", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#FFD21F", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-DO" className={`${inter.variable} ${archivo.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#contenido" className="sr-only z-50 rounded-full bg-tinta px-5 py-3 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Saltar al contenido
        </a>
        <AvisoConexion />
        <RegistroApp />
        {children}
      </body>
    </html>
  );
}
