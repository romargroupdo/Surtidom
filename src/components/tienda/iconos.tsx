import { Battery, Bolt, Cable, Car, Drill, Droplets, Fan, Faucet, Hammer, HardHat, Headphones, House, Lightbulb, Lock, Package, PaintRoller, PlugZap, Ruler, Shield, Smartphone, SprayCan, Sprout, Sun, Wrench, Zap, type LucideIcon } from "lucide-react";

const ICONOS: Record<string, [texto: string, icono: LucideIcon]> = {
  package: ["Paquete", Package], "plug-zap": ["Cargador", PlugZap], cable: ["Cable", Cable], shield: ["Protección", Shield], headphones: ["Audífonos", Headphones], car: ["Carro", Car], smartphone: ["Celular", Smartphone],
  lightbulb: ["Bombillo", Lightbulb], sun: ["Sol", Sun], droplets: ["Agua", Droplets], fan: ["Abanico", Fan], hammer: ["Martillo", Hammer], wrench: ["Llave", Wrench], drill: ["Taladro", Drill], zap: ["Electricidad", Zap],
  faucet: ["Grifo", Faucet], bolt: ["Tornillo", Bolt], "paint-roller": ["Pintura", PaintRoller], "spray-can": ["Aerosol", SprayCan], lock: ["Candado", Lock], ruler: ["Regla", Ruler], battery: ["Batería", Battery],
  "hard-hat": ["Casco", HardHat], sprout: ["Planta", Sprout], house: ["Casa", House],
};
export const OPCIONES_ICONO = Object.entries(ICONOS).map(([valor, [texto]]) => ({ valor, texto }));

export function IconoCategoria({ nombre, className }: { nombre: string; className?: string }) {
  const Icono = ICONOS[nombre]?.[1] ?? Package;
  return <Icono aria-hidden className={className} />;
}
