import type { Rol } from "@/lib/auth";

/** Secciones del panel. */
export const SECCIONES: { slug: string; titulo: string; roles: Rol[] }[] = [
  { slug: "pedidos", titulo: "Pedidos", roles: ["admin", "almacen"] },
  { slug: "pagos", titulo: "Pagos por revisar", roles: ["admin"] },
  { slug: "productos", titulo: "Productos", roles: ["admin"] },
  { slug: "inventario", titulo: "Inventario", roles: ["admin", "almacen"] },
  { slug: "devoluciones", titulo: "Devoluciones", roles: ["admin", "almacen"] },
  { slug: "clientes", titulo: "Clientes", roles: ["admin"] },
  { slug: "negocios", titulo: "Negocios", roles: ["admin"] },
  { slug: "zonas", titulo: "Zonas y tarifas", roles: ["admin"] },
  { slug: "banners", titulo: "Banners", roles: ["admin"] },
  { slug: "cupones", titulo: "Cupones", roles: ["admin"] },
  { slug: "metodos-de-pago", titulo: "Métodos de pago", roles: ["admin"] },
  { slug: "reportes", titulo: "Reportes", roles: ["admin"] },
  { slug: "equipo", titulo: "Equipo y roles", roles: ["admin"] },
  { slug: "configuracion", titulo: "Configuración", roles: ["admin"] },
  { slug: "registro", titulo: "Registro de cambios", roles: ["admin"] },
];
