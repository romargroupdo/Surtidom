/** Sugerencias de los campos del panel. Siempre se puede escribir otra cosa. */
export type Opcion = { valor: string; texto?: string; detalle?: string };
const con = (sufijo: string, ...n: number[]): Opcion[] => n.map((x) => ({ valor: String(x), texto: `${x}${sufijo}` }));
const textos = (...t: string[]): Opcion[] => t.map((valor) => ({ valor }));

export const GANANCIAS = con("%", 10, 15, 20, 25, 30, 35, 40, 50, 60, 75, 100, 150);
export const ITBIS: Opcion[] = [{ valor: "18", texto: "18%", detalle: "Tasa general" }, { valor: "16", texto: "16%", detalle: "Tasa reducida" }, { valor: "0", texto: "0%", detalle: "Exento" }];
export const CANTIDADES = con(" unidades", 3, 6, 10, 12, 20, 24, 36, 48, 50, 100);
export const POR_CAJA = con(" por caja", 6, 10, 12, 20, 24, 36, 48, 50, 100);
export const PESOS: Opcion[] = [["25", "25 g"], ["50", "50 g"], ["100", "100 g"], ["200", "200 g"], ["300", "300 g"], ["500", "500 g"], ["1000", "1 kg"], ["2000", "2 kg"], ["5000", "5 kg"], ["10000", "10 kg"], ["20000", "20 kg"]].map(([valor, texto]) => ({ valor, texto }));
export const VARIANTES = textos("Única", "Negro", "Blanco", "Gris", "Azul", "Rojo", "Verde", "Rosado", "Dorado", "Plateado", "Transparente", "1 metro", "2 metros", "3 metros");
export const GARANTIAS = textos("Sin garantía", "7 días por defecto de fábrica", "15 días por defecto de fábrica", "30 días por defecto de fábrica", "3 meses por defecto de fábrica", "6 meses por defecto de fábrica", "1 año por defecto de fábrica");
export const MINIMOS = con(" unidades", 3, 5, 10, 20, 50);

export const MOTIVOS_AJUSTE = textos("Compra a proveedor", "Conteo físico", "Mercancía dañada", "Pérdida o robo", "Uso interno", "Error al registrar");
export const MOTIVOS_DEVOLUCION = textos("Defecto de fábrica", "Llegó dañado", "No es lo que pidió", "Falta una pieza", "Cambió de opinión");
export const MOTIVOS_CANCELAR = textos("El cliente lo pidió", "No hay existencia", "No pudimos contactar al cliente", "No llegó el pago", "Dirección fuera de nuestras zonas", "Pedido repetido");
export const MOTIVOS_DEVUELTO = textos("El cliente no lo recibió", "El cliente rechazó el pedido", "Dirección incorrecta", "Llegó dañado", "Defecto de fábrica");
export const MOTIVOS_FALLO = textos("No había nadie", "El cliente no respondió", "Dirección incorrecta", "El cliente pidió otra fecha", "No tenía el pago listo", "No se pudo llegar al lugar");
export const MOTIVOS_COMPROBANTE = textos("El dinero no ha llegado a la cuenta", "El monto no coincide", "El comprobante no se lee", "El comprobante es de otra transferencia", "Se envió a otra cuenta");
export const MOTIVOS_NEGOCIO = textos("El RNC o la cédula no coincide", "Faltan datos del negocio", "No pudimos contactarte", "No es un negocio de reventa");
export const EMPRESAS_ENVIO = textos("Mensajero propio", "Caribe Pack", "Metro Pac", "Vimenca", "Uber", "inDrive");

export const BANCOS = textos("Banco Popular Dominicano", "Banreservas", "Banco BHD", "Scotiabank", "Banco Santa Cruz", "Banco Promerica", "Banco Caribe", "Banco BDI", "Qik Banco Digital", "Asociación Popular de Ahorros y Préstamos", "Asociación Cibao de Ahorros y Préstamos", "Asociación La Nacional de Ahorros y Préstamos");
export const TIPOS_CUENTA = textos("Ahorros en pesos", "Corriente en pesos", "Ahorros en dólares");
export const HORAS = con(" horas", 12, 24, 48, 72);
export const DIAS: Opcion[] = [{ valor: "0", texto: "El mismo día" }, { valor: "1", texto: "1 día" }, ...con(" días", 2, 3, 4, 5, 7)];
export const MONTOS = (...n: number[]): Opcion[] => n.map((x) => ({ valor: String(x), texto: `RD$ ${x.toLocaleString("en-US")}` }));
export const USOS = [{ valor: "1", texto: "1 vez" }, ...con(" veces", 2, 3, 5, 10, 50, 100, 500)];
export const BOTONES = textos("Ver productos", "Comprar ahora", "Ver ofertas", "Conocer más");
export const PAGINAS: Opcion[] = [{ valor: "/categorias", detalle: "Todas las categorías" }, { valor: "/crear-cuenta?tipo=empresa", detalle: "Registro de empresas" }];
