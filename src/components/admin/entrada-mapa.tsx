"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, LocateFixed } from "lucide-react";
import { EntradaLista } from "@/components/admin/entrada-lista";
import type { Motor, Opciones } from "@/components/mapa/motor";
import { Boton } from "@/components/ui/basicos";
import { buscarLugares, buscarZona, direccionEn, type Lugar } from "@/lib/buscar-lugar";
import { CENTROS, leerUbicacion, type Punto } from "@/lib/ubicacion";

const textoDe = (p: Punto) => `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;

/** Ubicación con pin: se busca la dirección, se toca el mapa o se arrastra el pin. Se envían las coordenadas en `name`. */
export function EntradaMapa({ name, etiqueta, inicial, provincia, municipio, sector, error, alHallar }:
  { name: string; etiqueta: string; inicial: string; provincia?: string; /** Al cambiar, el pin se quita: era de otro lugar. */ municipio?: string; sector?: string; /** Se quita al poner el pin. */ error?: string; /** Dirección que hay en el punto elegido. */ alHallar?: (l: Lugar) => void }) {
  const caja = useRef<HTMLDivElement>(null), marco = useRef<HTMLDivElement>(null), motor = useRef<Motor>(null);
  const [moderno, setModerno] = useState(true);
  const [punto, setPunto] = useState(() => leerUbicacion(inicial));
  const [texto, setTexto] = useState(inicial);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);
  const centro = useRef<[number, number]>(undefined);
  const turno = useRef(0); // la respuesta de un punto viejo no pisa la del nuevo

  const elegido = useRef<Lugar>(null);

  const marcar = (p: Punto, { centrar = false, escribiendo = false } = {}) => {
    const t = textoDe(p);
    if (!leerUbicacion(t)) { setAviso("Ese lugar está fuera del país."); return false; }
    const yo = ++turno.current, antes = elegido.current;
    setAviso(""); setPunto(p);
    motor.current?.poner(p, centrar);
    if (!escribiendo) {
      setTexto(t);
      // Arrastrar el pin no le quita el foco al campo que se estaba escribiendo, y ese no se actualizaría.
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    }
    // Sin la dirección el punto sigue valiendo: solo se quedan los números.
    void (async () => {
      const calle = (await motor.current?.calleEn?.(p).catch(() => null)) ?? null;
      const l = yo === turno.current ? await direccionEn(p, calle, antes?.calle) : null;
      if (!l || yo !== turno.current) return;
      const h = antes?.numero && l.calle === antes.calle ? { ...l, numero: antes.numero } : l;
      elegido.current = h;
      if (!escribiendo) setTexto([[h.texto, h.numero].filter(Boolean).join(" "), h.detalle].filter(Boolean).join(", "));
      alHallar?.(h);
    })();
    return true;
  };
  const quitar = () => { turno.current++; motor.current?.quitarPin(); setPunto(null); };
  const vivos = useRef({ marcar, punto });
  useEffect(() => { vivos.current = { marcar, punto }; });

  useEffect(() => {
    let vivo = true;
    const opciones = (): Opciones => ({ inicial: vivos.current.punto, centro: centro.current, alMarcar: (p) => vivos.current.marcar(p), alFallar: setAviso });
    const crear = moderno
      ? import("@/components/mapa/moderno").then(({ mapaModerno }) => mapaModerno(caja.current!, opciones(), () => vivo))
      : import("@/components/mapa/respaldo").then(({ mapaRespaldo }) => mapaRespaldo(caja.current!, opciones()));
    crear.then((m) => {
      if (!vivo) return m.destruir();
      motor.current = m;
      // Mientras cargaba, la persona pudo elegir la zona o el punto.
      if (vivos.current.punto) m.poner(vivos.current.punto, true); else if (centro.current) m.centrar(centro.current, 13);
    }).catch(() => { if (!vivo) return; if (moderno) setModerno(false); else setAviso("El mapa no cargó. Pega la ubicación arriba."); });
    return () => { vivo = false; motor.current?.destruir(); motor.current = null; };
  }, [moderno]);

  // El pin de un municipio no sirve para otro.
  const [de, setDe] = useState(municipio);
  if (de !== municipio) { setDe(municipio); setPunto(null); setTexto(""); }
  useEffect(() => { turno.current++; elegido.current = null; if (!vivos.current.punto) motor.current?.quitarPin(); }, [municipio]);

  // Sin pin, el mapa sigue a lo elegido: provincia, municipio y sector.
  useEffect(() => {
    const cabecera = provincia ? CENTROS[provincia] : undefined;
    centro.current = cabecera;
    if (cabecera && !vivos.current.punto) motor.current?.centrar(cabecera, 13);
    if (!cabecera || !municipio) return;
    let vigente = true;
    const t = setTimeout(() => {
      if (vivos.current.punto) return;
      // Un sector que el mapa no conoce deja la vista en el municipio.
      buscarZona([sector, municipio].filter(Boolean).join(", "), cabecera).then((c) => c ?? (sector ? buscarZona(municipio, cabecera) : null)).then((c) => {
        if (!vigente || !c || vivos.current.punto) return;
        centro.current = c;
        motor.current?.centrar(c, sector ? 15 : 13);
      }, () => {});
    }, 800);
    return () => { vigente = false; clearTimeout(t); };
  }, [provincia, municipio, sector]);

  const buscar = useCallback(async (t: string): Promise<Lugar[]> => {
    if (t.trim().length < 3 || leerUbicacion(t)) return [];
    try { return await buscarLugares(t, centro.current); }
    catch { setAviso("No pudimos buscar ahora. Toca el lugar en el mapa."); return []; }
  }, []);
  const elegir = (l: Lugar) => {
    turno.current++;
    elegido.current = l;
    setAviso(""); setPunto(l.punto); setTexto(l.valor);
    motor.current?.poner(l.punto, true);
    alHallar?.(l);
  };
  const aqui = () => {
    if (!navigator.geolocation) return setAviso("Tu navegador no permite compartir la ubicación.");
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => { setBuscando(false); marcar({ lat: coords.latitude, lng: coords.longitude }, { centrar: true }); },
      () => { setBuscando(false); setAviso("No pudimos leer tu ubicación. Toca el lugar en el mapa."); }, { enableHighAccuracy: true, timeout: 15_000 });
  };
  return (
    <div ref={marco} className="space-y-3">
      <EntradaLista<Lugar> etiqueta={etiqueta} value={texto} maxLength={2000} aria-invalid={Boolean(error) && !punto} aria-required elegirConEnter buscar={buscar} alElegir={elegir}
        placeholder="Escribe la calle o un negocio cercano"
        ayuda="Elige un resultado y arrastra el pin hasta la puerta. También puedes tocar el mapa o pegar un enlace largo de Google Maps."
        onChange={(e) => {
          const v = e.target.value, p = leerUbicacion(v);
          setAviso(""); setTexto(v);
          if (p) { elegido.current = null; marcar(p, { centrar: true, escribiendo: true }); }
          else if (!v.trim()) quitar();
        }} />
      {/* Lo que se envía. Si un error le da el foco, pasa al campo que se ve. */}
      <input name={name} value={punto ? textoDe(punto) : ""} readOnly tabIndex={-1} aria-hidden className="sr-only" onFocus={() => marco.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus()} />
      <div key={moderno ? "m" : "r"} ref={caja} role="group" aria-label={`Mapa: ${etiqueta}`} className="isolate h-80 w-full overflow-hidden rounded-2xl border border-campo bg-suave sm:h-96 [&_.leaflet-control-zoom_a]:!size-11 [&_.leaflet-control-zoom_a]:!leading-[44px] [&_.maplibregl-ctrl-group_button]:!size-11" />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Boton type="button" variante="borde" onClick={aqui} disabled={buscando}>{buscando ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <LocateFixed aria-hidden className="size-5" />} Estoy en el lugar</Boton>
        <p className="text-sm text-gris tabular-nums">{punto ? textoDe(punto) : "Falta poner el pin"}</p>
      </div>
      {error && !punto && <p className="text-sm font-medium text-error">{error}</p>}
      <p role="status" className="text-sm text-gris empty:hidden">{aviso}</p>
    </div>
  );
}
