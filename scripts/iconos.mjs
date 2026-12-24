// npm run iconos: crea los iconos de la app desde public/brand/surtidom-simbolo.svg.
import { readFileSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("public/brand/surtidom-simbolo.svg", "utf8");
// Android recorta el icono en círculo y iPhone redondea las esquinas: fondo completo y símbolo dentro del 80% central.
const fondo = (escala) => Buffer.from(svg.replace(/ rx="\d+"/, "").replace(/scale\([\d.]+\)/, `scale(${escala})`));
const guardar = (origen, lado, ruta) => sharp(origen, { density: 600 }).resize(lado, lado).png({ compressionLevel: 9, palette: true }).toFile(ruta);
await Promise.all([
  guardar(Buffer.from(svg), 192, "public/brand/icono-192.png"),
  guardar(Buffer.from(svg), 512, "public/brand/icono-512.png"),
  guardar(fondo(0.62), 512, "public/brand/icono-512-adaptable.png"),
  guardar(fondo(0.72), 180, "src/app/apple-icon.png"),
]);
console.log("Iconos creados.");
