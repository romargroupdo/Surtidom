import type { Punto } from "@/lib/ubicacion";

/** Lo que cada mapa sabe hacer. EntradaMapa no necesita saber cuál está usando. */
export type Motor = {
  poner(p: Punto, centrar: boolean): void;
  quitarPin(): void;
  centrar(p: [number, number], acercamiento: number): void;
  /** Nombre de la calle dibujada bajo un punto, si el mapa lo sabe. */
  calleEn?(p: Punto): Promise<string | null>;
  destruir(): void;
};
export type Opciones = {
  inicial: Punto | null;
  centro?: [number, number];
  /** Tocaron el mapa o soltaron el pin. Devuelve falso si el lugar no vale. */
  alMarcar: (p: Punto) => boolean;
  alFallar: (aviso: string) => void;
};
export const PIN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M12 23s8-7.6 8-13.5a8 8 0 1 0-16 0C4 15.4 12 23 12 23Z" fill="#ffd21f" stroke="#15130d" stroke-width="1.6"/><circle cx="12" cy="9.5" r="3" fill="#15130d"/></svg>';
export const PAIS: [number, number] = [18.8, -70.2];
