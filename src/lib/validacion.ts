import { z } from "zod";
import { leerUbicacion } from "@/lib/ubicacion";

const soloDigitos = (v: unknown) => (typeof v === "string" ? v.replace(/\D/g, "") : v);
const texto = (min: number, max: number, mensaje: string) => z.string().trim().min(min, mensaje).max(max, `Máximo ${max} caracteres`);

export const telefonoRD = z.preprocess(
  (v) => {
    const d = soloDigitos(v);
    return typeof d === "string" && d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  },
  z.string().regex(/^(809|829|849)\d{7}$/, "Escribe un teléfono dominicano de 10 dígitos"),
);
export const rncOCedula = z.preprocess(
  soloDigitos,
  z.string().regex(/^(\d{9}|\d{11})$/, "El RNC lleva 9 dígitos y la cédula 11"),
);
const correo = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
  z.email("Escribe un correo válido"),
);
const clave = z.string().min(8, "Usa al menos 8 caracteres").max(72, "Máximo 72 caracteres");

export const esquemaEntrar = z.object({ correo, clave: z.string().min(1, "Escribe tu contraseña") });
export const esquemaRegistro = z.object({
  nombre: texto(2, 120, "Escribe tu nombre"),
  telefono: telefonoRD,
  correo,
  clave,
});
export const esquemaRecuperar = z.object({ correo });
export const esquemaClave = z
  .object({ clave, repetir: z.string() })
  .refine((d) => d.clave === d.repetir, { path: ["repetir"], message: "Las contraseñas no coinciden" });
export const esquemaPerfil = z.object({ nombre: texto(2, 120, "Escribe tu nombre"), telefono: telefonoRD });
export const esquemaNegocio = z.object({
  nombre: texto(2, 160, "Escribe el nombre del negocio"),
  documento: rncOCedula,
  telefono: telefonoRD,
  direccion: texto(5, 300, "Escribe la dirección"),
  tipo: texto(2, 80, "Elige el tipo de negocio"),
});

export const TIPOS_NEGOCIO = ["Colmado", "Tienda de celulares", "Tienda de tecnología", "Ferretería", "Supermercado", "Venta en línea", "Otro"];
/** Registro de empresa: cuenta y solicitud juntas. "nombre" es la persona de contacto. */
export const esquemaRegistroEmpresa = esquemaRegistro.extend({
  empresa: esquemaNegocio.shape.nombre,
  documento: esquemaNegocio.shape.documento,
  direccion: esquemaNegocio.shape.direccion,
  tipo: esquemaNegocio.shape.tipo,
});
/** Solicitud guardada en los datos del usuario mientras confirma su correo. Él puede editarlos: se validan otra vez al usarlos. */
export const esquemaSolicitud = z.object({
  name: esquemaNegocio.shape.nombre, tax_id: rncOCedula, phone: telefonoRD, address: esquemaNegocio.shape.direccion, business_type: esquemaNegocio.shape.tipo,
});
export type Solicitud = z.infer<typeof esquemaSolicitud>;

export const esquemaContacto = esquemaPerfil;

/** Cédula de 11 dígitos o pasaporte. */
export const documento = z.string("Escribe la cédula o el pasaporte").transform((v) => v.replace(/[\s-]/g, "").toUpperCase())
  .refine((v) => (/^\d+$/.test(v) ? v.length === 11 : /^[A-Z0-9]{5,20}$/.test(v)), "La cédula lleva 11 dígitos. Si es pasaporte, escribe sus letras y números");
const opcional = <T extends z.ZodType>(t: T) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v ?? undefined), t.optional());

const coordenada = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(min).max(max).optional());
const direccion = z.object({
  municipio: z.string().regex(/^DO\d{6}$/, "Elige el municipio"),
  sector: texto(2, 80, "Escribe el sector"),
  calle: texto(2, 120, "Escribe la calle"),
  numero: texto(1, 40, "Escribe el número de casa o edificio"),
  referencia: texto(3, 300, "Escribe una referencia para encontrarte"),
  // Límites aproximados del país: evita guardar una ubicación de otro lugar.
  latitud: coordenada(17, 20.5),
  longitud: coordenada(-72.5, -68),
  documento: opcional(documento),
  codigoPostal: opcional(z.string().trim().regex(/^\d{5}$/, "El código postal lleva 5 números")),
});
/** El mapa entrega un solo texto con las dos coordenadas. */
export function conUbicacion<T extends object>(d: T) {
  const u = "ubicacion" in d && typeof d.ubicacion === "string" ? leerUbicacion(d.ubicacion) : null;
  return u ? { ...d, latitud: u.lat, longitud: u.lng } : d;
}
const ubicacionCompleta = (d: { latitud?: number; longitud?: number }) => (d.latitud === undefined) === (d.longitud === undefined);
const sinUbicacion = { path: ["latitud"], message: "La ubicación no es válida" };
export const esquemaDireccion = direccion.refine(ubicacionCompleta, sinUbicacion);
/** Juyendo exige además la cédula o el pasaporte y el punto en el mapa. */
export const paraJuyendo = (d: { documento?: string; latitud?: number }) =>
  ({ ...(!d.documento && { documento: "Escribe la cédula o el pasaporte" }), ...(d.latitud === undefined && { latitud: "Toca el mapa para marcar dónde se entrega" }) }) as Record<string, string>;
export const esquemaDireccionGuardada = direccion
  .extend({ etiqueta: texto(1, 40, "Ponle un nombre, como Casa"), telefono: telefonoRD, principal: z.preprocess((v) => v === "on", z.boolean()) })
  .refine(ubicacionCompleta, sinUbicacion);
export type Direccion = z.infer<typeof esquemaDireccion>;

export const TIPOS_FISCALES = {
  credito_fiscal: "Crédito fiscal",
  regimen_especial: "Régimen especial",
  gubernamental: "Gubernamental",
} as const;
export type TipoFiscal = keyof typeof TIPOS_FISCALES;
export const esquemaFiscal = z.object({
  tipo: z.enum(Object.keys(TIPOS_FISCALES) as [TipoFiscal, ...TipoFiscal[]], "Elige el tipo"),
  documento: rncOCedula,
  razon: texto(2, 160, "Escribe la razón social"),
});
const cupon = z.string().trim().max(30).default("");
export const esquemaCotizar = z.object({
  municipio: z.string().regex(/^DO\d{6}$/), sector: z.string().trim().max(80), cupon, telefono: telefonoRD,
});
export const esquemaPedido = z.object({
  clave: z.uuid(),
  contacto: esquemaContacto,
  direccion: esquemaDireccion,
  guardarDireccion: z.boolean(),
  /** Dirección guardada a la que le faltaban datos: se completa en vez de duplicarla. */
  direccionId: z.uuid().nullable().default(null),
  metodo: z.enum(["transferencia", "contra_entrega", "tarjeta"]),
  cupon,
  fiscal: esquemaFiscal.nullable(),
  /** Total que vio el cliente. Solo se compara; el servidor cobra lo que él calcula. */
  totalVisto: z.number().int().nonnegative(),
});

export type EstadoForm = {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
};

/** Primer error por campo y valores para no borrar lo escrito. Nunca devuelve contraseñas. */
export function estadoInvalido(error: z.ZodError, form: FormData): EstadoForm {
  const errores: Record<string, string> = {};
  for (const i of error.issues) errores[String(i.path[0])] ??= i.message;
  return { errores, valores: valoresDe(form), mensaje: "Revisa los campos marcados." };
}
export function valoresDe(form: FormData): Record<string, string> {
  const valores: Record<string, string> = {};
  for (const [k, v] of form) {
    if (typeof v === "string" && !["clave", "repetir"].includes(k) && !k.startsWith("$")) valores[k] = v;
  }
  return valores;
}
