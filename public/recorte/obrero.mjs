// Quita el fondo dentro del navegador, aparte de la pantalla para no trabarla. La foto no sale del equipo.
import * as ort from "./ort/ort.wasm.min.mjs";

const LADO = 1024;
ort.env.wasm.wasmPaths = new URL("./ort/", self.location.href).href;
ort.env.logLevel = "error";
let sesion;

async function bajar(avance) {
  const r = await fetch(new URL("./isnet-1.onnx", self.location.href));
  if (!r.ok) throw new Error("modelo");
  const total = Number(r.headers.get("content-length")) || 46_740_136, partes = [];
  let van = 0;
  for (const l = r.body.getReader(); ;) {
    const { done, value } = await l.read();
    if (done) break;
    partes.push(value);
    avance(Math.min(99, Math.round(((van += value.length) / total) * 100)));
  }
  return new Uint8Array(await new Blob(partes).arrayBuffer());
}
// Solo con el procesador: tarda mas que la tarjeta de video, pero funciona igual en todos los equipos.
const abrir = async (avance) => ort.InferenceSession.create(await bajar(avance), { executionProviders: ["wasm"] });
async function correr(datos) {
  const entrada = new ort.Tensor("float32", datos, [1, 3, LADO, LADO]);
  const r = await sesion.run({ [sesion.inputNames[0]]: entrada });
  const y = await r[sesion.outputNames[0]].getData();
  let min = Infinity, max = -Infinity;
  for (const v of y) { if (v < min) min = v; if (v > max) max = v; }
  if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error("resultado");
  return Uint8ClampedArray.from(y, (v) => (max > min ? ((v - min) / (max - min)) * 255 : 0));
}

self.onmessage = async ({ data: { id, pixeles } }) => {
  const decir = (m, t) => self.postMessage({ id, ...m }, t ?? []);
  try {
    sesion ??= await abrir((bajando) => decir({ bajando }));
    decir({ recortando: true });
    const n = LADO * LADO, f = new Float32Array(n * 3);
    let max = 1;
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) max = Math.max(max, pixeles[i * 4 + c]);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = pixeles[i * 4 + c] / max - 0.5;
    const m = await correr(f);
    decir({ mascara: m }, [m.buffer]);
  } catch (e) {
    decir({ error: String(e?.message ?? e) });
  }
};
