const dentro = (lat: number, lng: number) => lat >= 17 && lat <= 20.5 && lng >= -72.5 && lng <= -68;
/** Coordenadas sueltas ("19.22, -70.52") o un enlace largo de Google Maps. */
export type Punto = { lat: number; lng: number };
export function leerUbicacion(v: string): Punto | null {
  let t = v.trim();
  try { t = decodeURIComponent(t); } catch { /* se usa tal cual */ }
  const n = String.raw`(-?\d{1,2}(?:\.\d+)?)`;
  // En un enlace, !3d!4d es el lugar marcado; @ es solo el centro de la pantalla.
  for (const p of [`!3d${n}!4d${n}`, String.raw`[?&](?:q|query|destination|ll)=(?:loc:)?${n},\s*\+?${n}`, `@${n},${n}`, String.raw`^\(?${n}\s*,\s*${n}\)?$`]) {
    const m = new RegExp(p).exec(t);
    if (m && dentro(Number(m[1]), Number(m[2]))) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

/** Dónde se abre el mapa antes de poner el pin: ciudad cabecera, aproximada. */
export const CENTROS: Record<string, [number, number]> = {
  Azua: [18.453, -70.735], Baoruco: [18.481, -71.419], Barahona: [18.208, -71.1], "Dajabón": [19.548, -71.708], "Distrito Nacional": [18.477, -69.93], Duarte: [19.3, -70.252], "El Seibo": [18.765, -69.039],
  "Elías Piña": [18.877, -71.703], Espaillat: [19.394, -70.523], "Hato Mayor": [18.763, -69.257], "Hermanas Mirabal": [19.378, -70.418], Independencia: [18.492, -71.85], "La Altagracia": [18.615, -68.708], "La Romana": [18.427, -68.973],
  "La Vega": [19.222, -70.53], "María Trinidad Sánchez": [19.384, -69.847], "Monseñor Nouel": [18.937, -70.409], "Monte Cristi": [19.848, -71.646], "Monte Plata": [18.807, -69.784], Pedernales: [18.038, -71.744], Peravia: [18.28, -70.331],
  "Puerto Plata": [19.793, -70.688], "Samaná": [19.206, -69.336], "San Cristóbal": [18.417, -70.109], "San José de Ocoa": [18.546, -70.506], "San Juan": [18.806, -71.23], "San Pedro de Macorís": [18.462, -69.304],
  "Sánchez Ramírez": [19.053, -70.149], Santiago: [19.451, -70.697], "Santiago Rodríguez": [19.48, -71.341], "Santo Domingo": [18.488, -69.857], Valverde: [19.551, -71.078],
};
