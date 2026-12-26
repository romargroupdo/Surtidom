"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, ImagePlus, LoaderCircle, Trash2, Undo2 } from "lucide-react";
import { guardarFoto, prepararFoto } from "@/acciones/panel/productos";
import { Casilla } from "@/components/admin/campos";
import { Aviso, Boton, cx } from "@/components/ui/basicos";
import { aArchivo, perfeccionar } from "@/lib/recorte";
import { borrarZona, LADO_FOTO } from "@/lib/recorte-datos";
import { reducirImagen, subirBlob } from "@/lib/subir";

type Foto = { clave: number; nombre: string; original?: Blob; verOriginal?: string; limpia?: HTMLCanvasElement; usarLimpia: boolean; paso?: string; aviso?: string; error?: string };

/** Fotos elegidas y ya preparadas, a la espera de subirse. */
export function useFotos() {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const cuenta = useRef(0), cola = useRef<Promise<void>>(Promise.resolve()), urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const cambiar = (clave: number, c: Partial<Foto>) => setFotos((x) => x.map((f) => (f.clave === clave ? { ...f, ...c } : f)));
  const agregar = (archivos: File[]) => {
    for (const a of archivos.slice(0, 8)) {
      const clave = ++cuenta.current;
      setFotos((x) => [...x, { clave, nombre: a.name, usarLimpia: false, paso: "En espera" }]);
      // Una a la vez: cada recorte usa mucha memoria.
      cola.current = cola.current.then(async () => {
        try {
          cambiar(clave, { paso: "Leyendo la foto" });
          const original = await reducirImagen(a), verOriginal = URL.createObjectURL(original);
          urls.current.push(verOriginal);
          cambiar(clave, { original, verOriginal });
          const mapa = await createImageBitmap(a, { imageOrientation: "from-image" });
          const limpia = await perfeccionar(mapa, (paso) => cambiar(clave, { paso })).catch((e) => { console.warn("Recorte de foto", e); return undefined; });
          mapa.close();
          cambiar(clave, limpia ? { limpia, usarLimpia: true, paso: undefined } : { paso: undefined, aviso: limpia === null ? "No distinguimos el producto. Prueba con más luz y un fondo liso." : "No pudimos quitar el fondo en este equipo. Se usará la foto original." });
        } catch {
          cambiar(clave, { paso: undefined, error: "No pudimos leer esa foto. Usa JPG, PNG o WebP." });
        }
      });
    }
  };
  /** Sube las listas en orden. Devuelve el primer problema, si lo hay; las que faltan siguen aquí. */
  const subir = async (producto: string, alt: string, variante = ""): Promise<string | null> => {
    for (const f of fotos.filter((x) => x.original)) {
      try {
        const blob = f.usarLimpia && f.limpia ? await aArchivo(f.limpia) : f.original!;
        const r = await subirBlob(blob, () => prepararFoto(producto, blob.type));
        const g = "mensaje" in r ? r : await guardarFoto(producto, r.ruta, alt, variante);
        if (!("ok" in g && g.ok)) return g.mensaje ?? "No se pudo guardar la foto.";
        setFotos((x) => x.filter((y) => y.clave !== f.clave));
      } catch {
        return "No hubo conexión. Prueba otra vez.";
      }
    }
    return null;
  };
  return { fotos, agregar, cambiar, subir, quitar: (clave: number) => setFotos((x) => x.filter((f) => f.clave !== clave)), ocupada: fotos.some((f) => f.paso), listas: fotos.filter((f) => f.original && !f.paso).length };
}

export function CampoFotos({ fotos: h, etiqueta }: { fotos: ReturnType<typeof useFotos>; etiqueta: string }) {
  return (
    <div className="space-y-4">
      <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-campo bg-suave p-4 text-center hover:border-tinta has-focus-visible:outline-3 has-focus-visible:outline-tinta"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); h.agregar([...e.dataTransfer.files]); }}>
        <ImagePlus aria-hidden className="size-7" />
        <span className="font-semibold">{etiqueta}</span>
        <span className="text-sm text-gris">Le quitamos el fondo y la centramos. JPG, PNG o WebP.</span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={etiqueta} onChange={(e) => { h.agregar([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {h.fotos.length > 0 && <ul className="grid gap-4 sm:grid-cols-2">{h.fotos.map((f) => <Tarjeta key={f.clave} f={f} cambiar={(c) => h.cambiar(f.clave, c)} quitar={() => h.quitar(f.clave)} />)}</ul>}
    </div>
  );
}

function Tarjeta({ f, cambiar, quitar }: { f: Foto; cambiar: (c: Partial<Foto>) => void; quitar: () => void }) {
  const vista = useRef<HTMLCanvasElement>(null), antes = useRef<ImageData[]>([]);
  const [goma, setGoma] = useState(false);
  const [pasos, setPasos] = useState(0);
  const limpia = f.usarLimpia ? f.limpia : undefined;
  useEffect(() => {
    const c = vista.current?.getContext("2d");
    if (!c || !limpia) return;
    c.clearRect(0, 0, LADO_FOTO, LADO_FOTO);
    c.drawImage(limpia, 0, 0);
  }, [limpia, pasos]);
  const tocar = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!goma || !limpia) return;
    const r = e.currentTarget.getBoundingClientRect(), c = limpia.getContext("2d")!;
    const x = Math.min(LADO_FOTO - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * LADO_FOTO))), y = Math.min(LADO_FOTO - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * LADO_FOTO)));
    const copia = c.getImageData(0, 0, LADO_FOTO, LADO_FOTO), d = c.getImageData(0, 0, LADO_FOTO, LADO_FOTO);
    if (!borrarZona(d.data, LADO_FOTO, LADO_FOTO, x, y)) return;
    antes.current = [...antes.current.slice(-4), copia];
    c.putImageData(d, 0, 0);
    setPasos((n) => n + 1);
  };
  const deshacer = () => {
    const d = antes.current.pop();
    if (d) limpia!.getContext("2d")!.putImageData(d, 0, 0);
    setPasos((n) => n + 1);
  };
  return (
    <li className="space-y-3 rounded-2xl border border-borde p-3">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-suave">
        {limpia ? <canvas ref={vista} width={LADO_FOTO} height={LADO_FOTO} role="img" aria-label={`Foto sin fondo: ${f.nombre}`} onClick={tocar} className={cx("size-full", goma && "cursor-crosshair")} />
          // eslint-disable-next-line @next/next/no-img-element -- es un archivo del propio equipo, aún sin subir
          : f.verOriginal && <img src={f.verOriginal} alt={`Foto original: ${f.nombre}`} className={cx("size-full object-contain", f.paso && "opacity-40")} />}
        {f.paso && <p role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-[15px] font-semibold"><LoaderCircle aria-hidden className="size-7 animate-spin" />{f.paso}</p>}
      </div>
      {f.error && <Aviso tipo="error">{f.error}</Aviso>}
      {f.aviso && <Aviso>{f.aviso}</Aviso>}
      {f.limpia && <Casilla etiqueta="Sin fondo" checked={f.usarLimpia} onChange={(e) => { setGoma(false); cambiar({ usarLimpia: e.target.checked }); }} />}
      {goma && limpia && <p className="text-sm text-gris">Toca en la foto lo que quieras borrar.</p>}
      <div className="flex flex-wrap gap-2">
        {limpia && <Boton type="button" variante={goma ? "negro" : "borde"} aria-pressed={goma} onClick={() => setGoma(!goma)}><Eraser aria-hidden className="size-5" /> Borrar restos</Boton>}
        {limpia && pasos > 0 && goma && <Boton type="button" variante="borde" onClick={deshacer}><Undo2 aria-hidden className="size-5" /> Deshacer</Boton>}
        {!f.paso && <Boton type="button" variante="texto" onClick={quitar}><Trash2 aria-hidden className="size-5" /> Quitar foto</Boton>}
      </div>
    </li>
  );
}
