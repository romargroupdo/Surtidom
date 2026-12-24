type Lugar = { latitude: number | null; longitude: number | null; street: string; house_number: string; sector: string };
/** Usa la ubicación que compartió el cliente; si no la hay, busca por dirección. */
export const enlaceMapa = (o: Lugar, municipio = "") =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.latitude != null && o.longitude != null ? `${o.latitude},${o.longitude}` : `${o.street} ${o.house_number}, ${o.sector}, ${municipio}, República Dominicana`)}`;
