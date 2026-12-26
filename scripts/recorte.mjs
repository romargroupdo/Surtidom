// Copia el motor del recorte de fotos a public/. Asi se sirve desde la propia tienda y no desde otro sitio.
import { copyFileSync, mkdirSync } from "node:fs";
const de = "node_modules/onnxruntime-web/dist/", a = "public/recorte/ort/";
mkdirSync(a, { recursive: true });
for (const f of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) copyFileSync(de + f, a + f);
