// Imita la API de Juyendo según su OpenAPI, para probar sin cuenta, saldo ni mensajeros. Solo escucha en esta computadora.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const porClave = new Map(), porCodigo = new Map(), registro = [];
let n = 100_000_000, cotizado = {};
const ahora = () => new Date().toISOString().replace("Z", "+00:00");
const vista = ({ cuerpo, ...e }) => ({ ...e, destinatario: cuerpo.destinatario });
createServer(async (req, res) => {
  let t = ""; for await (const c of req) t += c;
  const ruta = new URL(req.url, "http://x"), p = ruta.pathname, json = t ? JSON.parse(t) : null;
  const dar = (http, x) => { res.writeHead(http, { "Content-Type": "application/json" }); res.end(JSON.stringify(x)); };
  const error = (http, codigo, mensaje, errores) => dar(http, { error: { codigo, mensaje, errores } });
  if (p === "/salud") return dar(200, {});
  if (p === "/cotizado") return dar(200, cotizado);
  if (p === "/registro") return dar(200, registro);
  if (req.headers.authorization !== "Bearer jy_test_e2e") return error(401, "token_invalido", "El token no es válido o fue revocado.");
  if (p === "/balance") return dar(200, { datos: { disponible: 1500.5, moneda: "DOP", permite_envios: true, saldo_bajo: false } });
  if (p === "/quotes") cotizado = json;
  if (p === "/quotes") return dar(200, { datos: { modo: "prueba", cobro: { flete: 250, itbis: 45.42, seguro: 2.36, total: 297.78, a_reservar: 297.78 } } });
  if (p === "/shipments" && req.method === "POST") {
    const clave = req.headers["idempotency-key"], d = json.destinatario;
    registro.push({ clave, ...json });
    if (porClave.has(clave)) return dar(200, { datos: vista(porClave.get(clave)) });
    const errores = {};
    if (d.provincia === "La Vega" && d.municipio === "La Vega") errores["destinatario.municipio"] = ["Ese municipio no existe."]; // su catálogo puede diferir
    if (d.sector === "Sector que no aparece") errores["destinatario.sector"] = ["Ese sector no existe."];
    if (d.cedula === "00000000000") errores["destinatario.cedula"] = ["La cédula no es válida."];
    if (!(d.nombre && d.telefono && d.direccion && (d.cedula || d.pasaporte) && d.lat && d.lng && json.paquete.peso_kg > 0 && json.paquete.articulos.every((a) => a.valor > 0) && json.remitente && json.punto_recogida)) errores.datos = ["Faltan datos."];
    if (Object.keys(errores).length) return error(422, "validacion", "Hay campos con errores.", errores);
    const codigo = `EN${++n}T`;
    const e = { id: randomUUID(), codigo_orden: codigo, modo: "prueba", referencia_externa: json.referencia_externa, confirmacion: "confirmado", creado_en: ahora(), estado: { codigo: "orden_creada", nombre: "Orden creada", actualizado_en: ahora() }, cobro: { flete: 250, itbis: 45.42, seguro: 2.36, total: 297.78, ajuste_por_medidas: null }, cuerpo: json };
    porClave.set(clave, e); porCodigo.set(codigo, e);
    if (d.cedula === "99999999999") return req.socket.destroy(); // se creó, pero la respuesta se perdió
    return dar(201, { datos: vista(e) });
  }
  if (p === "/shipments") return dar(200, { datos: [...porCodigo.values()].filter((e) => e.referencia_externa === ruta.searchParams.get("referencia_externa")).map(vista), paginacion: {} });
  const [, codigo, accion] = /^\/shipments\/(EN\d{9}T)(?:\/(\w+))?$/.exec(p) ?? [], e = porCodigo.get(codigo);
  if (!e) return error(404, "no_encontrado", "No existe.");
  if (accion === "label") { res.writeHead(200, { "Content-Type": "application/pdf" }); return res.end("%PDF-1.4 prueba"); }
  if (accion === "cancellation") return dar(200, { datos: { se_puede: true, motivo: null, gratis: true, cargo: 0 } });
  if (accion === "cancel") { e.estado = { codigo: "cancelada", nombre: "Cancelada", actualizado_en: ahora() }; return dar(200, { datos: { ...vista(e), cancelacion: { cargo: 0 } } }); }
  if (accion === "simulate") e.estado = { codigo: json.estado, nombre: json.estado, actualizado_en: ahora() };
  return dar(200, { datos: { ...vista(e), historial: [] } });
}).listen(3199, "127.0.0.1");
