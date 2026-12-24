import { cx } from "@/components/ui/basicos";

export function Simbolo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className}>
      <rect width="120" height="120" rx="28" fill="#FFD21F" />
      <Trazo color="#14120B" />
    </svg>
  );
}
/** Solo el trazo del símbolo, para decorar banners. */
export function Trazo({ color }: { color: string }) {
  return (
    <g fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" transform="translate(60 60) scale(0.84) translate(-60 -53)">
      <path d="M28 92H74A16 16 0 0 0 74 60H46A16 16 0 0 1 46 28H88" />
      <path d="M78 14L92 28L78 42" />
    </g>
  );
}
export function Logo({ claro, className }: { claro?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <Simbolo className="size-9" />
      <span className={cx("font-titulo text-2xl font-extrabold tracking-tight", claro ? "text-white" : "text-tinta")}>surtidom</span>
    </span>
  );
}
