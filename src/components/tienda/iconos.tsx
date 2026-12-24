import { Cable, Car, Headphones, Package, PlugZap, Shield, type LucideIcon } from "lucide-react";

const ICONOS: Record<string, LucideIcon> = { cable: Cable, car: Car, headphones: Headphones, "plug-zap": PlugZap, shield: Shield };

export function IconoCategoria({ nombre, className }: { nombre: string; className?: string }) {
  const Icono = ICONOS[nombre] ?? Package;
  return <Icono aria-hidden className={className} />;
}
