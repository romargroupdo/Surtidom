import { afinar, caja, encuadre, LADO_FOTO, yaRecortada } from "@/lib/recorte-datos";

export type Avance = (texto: string) => void;
type Mensaje = { id: number; bajando?: number; recortando?: boolean; mascara?: Uint8ClampedArray<ArrayBuffer>; error?: string };
const LADO = 1024, TOPE = 1800;
let obrero: Worker | null = null, turno = 0;

const lienzo = (ancho: number, alto: number) => {
  const l = document.createElement("canvas");
  l.width = ancho; l.height = alto;
  return { l, c: l.getContext("2d", { willReadFrequently: true })! };
};
function pedirMascara(pixeles: Uint8ClampedArray, avance: Avance): Promise<Uint8ClampedArray<ArrayBuffer>> {
  obrero ??= new Worker("/recorte/obrero.mjs", { type: "module" });
  const o = obrero, id = ++turno;
  return new Promise((si, no) => {
    const fin = (e?: Error) => { clearTimeout(reloj); o.removeEventListener("message", oir); o.removeEventListener("error", caer); if (e) { o.terminate(); obrero = null; no(e); } };
    const caer = () => fin(new Error("obrero"));
    // Sin noticias en 3 minutos: se deja la foto original en vez de esperar para siempre.
    let reloj = setTimeout(caer, 180_000);
    const oir = ({ data: m }: MessageEvent<Mensaje>) => {
      if (m.id !== id) return;
      if (m.error) return fin(new Error(m.error));
      if (m.mascara) { fin(); return si(m.mascara); }
      clearTimeout(reloj); reloj = setTimeout(caer, 180_000);
      avance(m.bajando !== undefined ? `Preparando el recortador, solo la primera vez: ${m.bajando}%` : "Quitando el fondo");
    };
    o.addEventListener("message", oir);
    o.addEventListener("error", caer);
    o.postMessage({ id, pixeles });
  });
}

/** Foto lista para la tienda: sin fondo, centrada y cuadrada. null si no se reconoció el producto. Lanza si el archivo no es una imagen. */
export async function perfeccionar(imagen: ImageBitmap, avance: Avance): Promise<HTMLCanvasElement | null> {
  const escala = Math.min(1, TOPE / Math.max(imagen.width, imagen.height));
  const ancho = Math.max(1, Math.round(imagen.width * escala)), alto = Math.max(1, Math.round(imagen.height * escala));
  const { l, c } = lienzo(ancho, alto);
  c.imageSmoothingQuality = "high";
  c.drawImage(imagen, 0, 0, ancho, alto);
  let px = c.getImageData(0, 0, ancho, alto);
  if (!yaRecortada(px.data)) {
    const chico = lienzo(LADO, LADO);
    chico.c.imageSmoothingQuality = "high";
    chico.c.fillStyle = "#fff";
    chico.c.fillRect(0, 0, LADO, LADO);
    chico.c.drawImage(l, 0, 0, LADO, LADO);
    const m = await pedirMascara(chico.c.getImageData(0, 0, LADO, LADO).data, avance);
    const velo = chico.c.createImageData(LADO, LADO);
    for (let i = 0; i < m.length; i++) velo.data[i * 4 + 3] = m[i];
    chico.c.putImageData(velo, 0, 0);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(chico.l, 0, 0, ancho, alto);
    px = c.getImageData(0, 0, ancho, alto);
    afinar(px.data);
    c.putImageData(px, 0, 0);
  }
  const zona = caja(px.data, ancho, alto);
  if (!zona) return null;
  const e = encuadre(zona), final = lienzo(LADO_FOTO, LADO_FOTO);
  final.c.imageSmoothingQuality = "high";
  final.c.drawImage(l, zona.x, zona.y, zona.ancho, zona.alto, e.x, e.y, e.ancho, e.alto);
  return final.l;
}
/** WebP con transparencia; Safari no lo crea y entrega PNG, que también sirve. */
export const aArchivo = (l: HTMLCanvasElement): Promise<Blob> => new Promise((si, no) => l.toBlob((b) => (b ? si(b) : no(new Error("imagen"))), "image/webp", 0.9));
