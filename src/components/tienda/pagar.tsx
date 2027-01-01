"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Banknote, Check, ClipboardCheck, CreditCard, Landmark, LoaderCircle, MapPin, MessageCircle, Truck, User, Wallet, type LucideIcon } from "lucide-react";
import type { z } from "zod";
import { guardarContacto } from "@/acciones/cuenta";
import { cotizarPedido, crearPedido } from "@/acciones/pedido";
import { CamposDireccion } from "@/components/tienda/campos-direccion";
import { Totales } from "@/components/tienda/totales";
import { Aviso, Boton, cx, Tarjeta } from "@/components/ui/basicos";
import { BotonEnviar } from "@/components/ui/enviar";
import { CampoForm } from "@/components/ui/formulario";
import type { Cotizacion, LineaCarrito } from "@/lib/carrito";
import type { Cobertura } from "@/lib/catalogo";
import type { DireccionGuardada } from "@/lib/direcciones";
import { dinero, METODO_ENVIO, plazo, telefono } from "@/lib/formato";
import { urlArchivo } from "@/lib/sitio";
import { conUbicacion, esquemaContacto, esquemaDireccion, esquemaFiscal, paraJuyendo, TIPOS_FISCALES, type Direccion } from "@/lib/validacion";

type Props = {
  /** Nueva en cada carga: evita que dos toques creen dos pedidos. */
  clave: string;
  conCuenta: boolean;
  contacto: { nombre: string; telefono: string };
  /** A la cuenta le falta nombre o teléfono: lo que se escriba aquí se guarda en ella. */
  perfilIncompleto: boolean;
  negocio: { documento: string; razon: string } | null;
  direcciones: DireccionGuardada[];
  municipio: string;
  cobertura: Cobertura;
  /** El envío lo hace y lo cobra Juyendo: pide sus datos y muestra su desglose. */
  juyendo: boolean;
  whatsapp: string | null;
  metodos: { codigo: string; nombre: string; descripcion: string }[];
  lineas: LineaCarrito[];
  inicial: Cotizacion;
};
type Errores = Record<string, string>;
const PASOS: [string, LucideIcon][] = [["Tus datos", User], ["Dirección", MapPin], ["Envío", Truck], ["Pago", Wallet], ["Resumen", ClipboardCheck]];
const ICONO_PAGO: Record<string, LucideIcon> = { transferencia: Landmark, contra_entrega: Banknote, tarjeta: CreditCard };
const sinMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const erroresDe = (e: z.ZodError) => Object.fromEntries(e.issues.toReversed().map((i) => [String(i.path[0]), i.message])) as Errores;
const textoDireccion = (d: Direccion, zonas: Cobertura) =>
  `${d.calle} ${d.numero}, ${d.sector}, ${zonas.flatMap((p) => p.municipios).find((m) => m.codigo === d.municipio)?.nombre ?? ""}`;

export function Pagar(p: Props) {
  const [paso, setPaso] = useState(() => (esquemaContacto.safeParse(p.contacto).success ? 1 : 0)); // con cuenta ya se saben los datos
  const [llegado, setLlegado] = useState(paso); // el paso más lejano: al corregir uno anterior se vuelve ahí
  const [contacto, setContacto] = useState(p.contacto);
  const [direccion, setDireccion] = useState<Direccion | null>(null);
  const [guardar, setGuardar] = useState(true);
  const [porCompletar, setPorCompletar] = useState<string | null>(null);
  const [elegida, setElegida] = useState(p.direcciones[0]?.id ?? "nueva");
  const [elegidaUsada, setElegidaUsada] = useState(elegida);
  const [q, setQ] = useState<Cotizacion | null>(null);
  const [metodo, setMetodo] = useState("");
  const [cupon, setCupon] = useState("");
  const [conFiscal, setConFiscal] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<ReactNode>(null);
  const [cargando, cargar] = useTransition();
  const [respuesta, confirmar, enviando] = useActionState(crearPedido, {});
  const titulo = useRef<HTMLHeadingElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLOListElement>(null);
  const [alturas, setAlturas] = useState<number[]>([]);
  const pasoVisto = useRef(paso);

  // Carrito o precios nuevos desde el servidor: hay que volver a calcular el envío.
  const [claveVista, setClaveVista] = useState(p.clave);
  if (claveVista !== p.clave) {
    setClaveVista(p.clave);
    setQ(null);
    setPaso((x) => Math.min(x, 1));
    setLlegado((x) => Math.min(x, 1));
  }
  // Cambió los datos en su cuenta y volvió: la página se conserva en memoria con los anteriores.
  const [contactoVisto, setContactoVisto] = useState(p.contacto);
  if (contactoVisto.nombre !== p.contacto.nombre || contactoVisto.telefono !== p.contacto.telefono) {
    setContactoVisto(p.contacto);
    setContacto(p.contacto);
  }
  // Si el servidor rechazó el pedido, trae los montos al día.
  const [respuestaVista, setRespuestaVista] = useState(respuesta);
  if (respuestaVista !== respuesta) {
    setRespuestaVista(respuesta);
    if (respuesta.cotizacion) setQ(respuesta.cotizacion);
  }

  // Las tarjetas se deslizan desde donde estaban. La página ya tiene su tamaño final, así que nada estorba al tocar.
  useLayoutEffect(() => {
    if (!alturas.length || sinMovimiento()) return;
    [...lista.current!.children].forEach((li, i) => {
      const d = alturas[i] - (li as HTMLElement).offsetTop;
      if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 350, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    });
  }, [alturas]);
  useEffect(() => {
    if (pasoVisto.current === paso) return;
    pasoVisto.current = paso;
    titulo.current?.focus({ preventScroll: true });
    const tarjeta = lista.current!.children[paso] as HTMLElement;
    const arriba = lista.current!.getBoundingClientRect().top + tarjeta.offsetTop; // sin contar el deslizamiento; en celular el menú tapa la parte de abajo
    if (arriba < 0 || arriba + tarjeta.offsetHeight > innerHeight - (innerWidth < 1024 ? 90 : 0)) scrollTo({ top: scrollY + arriba - 16, behavior: sinMovimiento() ? "instant" : "smooth" });
  }, [paso]);
  useEffect(() => {
    if (Object.keys(errores).length) cuerpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errores]);

  const ir = (n: number) => {
    setErrores({});
    setAviso(null);
    if (n !== paso) setAlturas([...document.querySelectorAll<HTMLElement>("#pasos > li")].map((li) => li.offsetTop));
    setPaso(n);
    setLlegado((x) => Math.max(x, n));
  };
  const dejarIgual = () => {
    setElegida(elegidaUsada);
    ir(llegado);
  };
  /** Las direcciones guardadas antes de exigir el pin se completan aquí. */
  const faltan = (d: DireccionGuardada) => d.latitud === undefined || d.longitud === undefined || (p.juyendo && !d.documento);
  const enviar = (fn: (f: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    fn(new FormData(e.currentTarget));
  };

  function pasoContacto(f: FormData) {
    const r = esquemaContacto.safeParse(Object.fromEntries(f));
    if (!r.success) return setErrores(erroresDe(r.error));
    if (p.perfilIncompleto) startTransition(() => guardarContacto(r.data));
    const nuevo = { nombre: r.data.nombre, telefono: telefono(r.data.telefono) };
    if (llegado < 2 || !direccion || nuevo.telefono === contacto.telefono) {
      setContacto(nuevo);
      return ir(Math.max(llegado, 1));
    }
    // El cupón y el pago al recibir dependen del teléfono: se revisan antes de volver a donde estaba.
    setErrores({});
    setAviso(null);
    cargar(async () => {
      const x = await cotizarPedido({ municipio: direccion.municipio, sector: direccion.sector, telefono: nuevo.telefono, cupon });
      if (!x.cotizacion) return setAviso(x.mensaje);
      setContacto(nuevo);
      setQ(x.cotizacion);
      const sinPago = metodo === "contra_entrega" && x.cotizacion.sinPagoAlRecibir;
      if (sinPago) setLlegado(3);
      ir(!x.cotizacion.zona ? 1 : sinPago ? 3 : llegado);
      if (x.cotizacion.cupon?.error) {
        setCupon("");
        setAviso(x.cotizacion.cupon.error);
      }
    });
  }
  function pasoDireccion(f: FormData) {
    const guardada = p.direcciones.find((d) => d.id === elegida);
    const completa = guardada && !faltan(guardada);
    const r = esquemaDireccion.safeParse(completa ? guardada : conUbicacion({ municipio: "", ...Object.fromEntries(f) }));
    const falta = p.juyendo ? paraJuyendo(completa ? guardada : conUbicacion(Object.fromEntries(f))) : {};
    if (!r.success || Object.keys(falta).length) return setErrores({ ...falta, ...(!r.success && erroresDe(r.error)) });
    setErrores({});
    setAviso(null);
    setDireccion(r.data);
    setElegidaUsada(elegida);
    setLlegado(1); // otra dirección puede cambiar el envío y las formas de pago
    setGuardar(!completa && f.get("guardar") === "on");
    setPorCompletar(guardada && !completa ? guardada.id : null);
    cargar(async () => {
      const x = await cotizarPedido({ municipio: r.data.municipio, sector: r.data.sector, telefono: contacto.telefono, cupon });
      if (!x.cotizacion) return setAviso(x.mensaje);
      setQ(x.cotizacion);
      if (x.cotizacion.zona) return ir(2);
      setAviso(
        <>
          Todavía no entregamos en esa dirección.
          {p.whatsapp && <a href={`https://wa.me/1${p.whatsapp}?text=${encodeURIComponent(`Hola, ¿pueden entregar en ${textoDireccion(r.data, p.cobertura)}?`)}`} target="_blank" rel="noopener noreferrer" className="mt-1 flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"><MessageCircle aria-hidden className="size-5" /> Consultar por WhatsApp</a>}
        </>,
      );
    });
  }
  const aplicar = (codigo: string) => cargar(async () => {
    const x = await cotizarPedido({ municipio: direccion!.municipio, sector: direccion!.sector, telefono: contacto.telefono, cupon: codigo });
    if (!x.cotizacion) return setErrores({ cupon: x.mensaje ?? "" });
    if (x.cotizacion.cupon?.error) return setErrores({ cupon: x.cotizacion.cupon.error });
    setErrores({});
    setCupon(codigo);
    setQ(x.cotizacion);
  });
  function pasoFinal(f: FormData) {
    let fiscal = null;
    if (conFiscal) {
      const r = esquemaFiscal.safeParse(Object.fromEntries(f));
      if (!r.success) return setErrores(erroresDe(r.error));
      fiscal = r.data;
    }
    setErrores({});
    startTransition(() => confirmar({ clave: p.clave, contacto, direccion, guardarDireccion: guardar, direccionId: porCompletar, metodo, cupon, fiscal, totalVisto: q!.total }));
  }

  const siguiente = (texto = "Continuar") => (
    <BotonEnviar disabled={cargando} className="w-full sm:w-auto sm:min-w-52">{cargando && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{texto}</BotonEnviar>
  );
  const guardadaElegida = p.direcciones.find((d) => d.id === elegida), incompleta = guardadaElegida && faltan(guardadaElegida);
  const escrita = direccion ?? (incompleta ? guardadaElegida : null);
  const elegido = p.metodos.find((m) => m.codigo === metodo);
  const noDisponible = (codigo: string) => (codigo === "contra_entrega" ? q?.sinPagoAlRecibir : null);
  const opcion = "flex cursor-pointer gap-3 rounded-2xl border p-4 transition-[background-color,border-color,box-shadow] duration-200 has-checked:border-tinta has-checked:bg-suave has-checked:shadow-[inset_0_0_0_1px_var(--color-tinta)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-tinta";
  /** Al corregir un paso ya hecho: volver sin cambiar nada. */
  const igual = paso < llegado && <Boton type="button" variante="texto" disabled={cargando} onClick={dejarIgual} className="w-full sm:w-auto">Dejar como estaba</Boton>;
  const resumenes: ReactNode[] = [
    <>{contacto.nombre}, <span className="whitespace-nowrap">{telefono(contacto.telefono)}</span></>,
    direccion && textoDireccion(direccion, p.cobertura),
    q?.zona && `${METODO_ENVIO[q.zona.metodo]}, ${q.envio ? dinero(q.envio) : "gratis"}`,
    elegido?.nombre,
  ];

  const contenido: (() => ReactNode)[] = [
    () => (
      <form key={`${contacto.nombre} ${contacto.telefono}`} onSubmit={enviar(pasoContacto)} noValidate className="space-y-5">
        {!p.conCuenta && <p className="text-[15px] text-gris">Compra como invitado o <Link href="/entrar?volver=/pagar" className="font-medium text-tinta underline underline-offset-4">entra a tu cuenta</Link>.</p>}
        <CampoForm campo={{ nombre: "nombre", etiqueta: "Nombre completo", autoComplete: "name", maxLength: 120 }} error={errores.nombre} valor={contacto.nombre} />
        <CampoForm campo={{ nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel-national", ayuda: "Te llamaremos a este número para la entrega." }} error={errores.telefono} valor={contacto.telefono} />
        {p.conCuenta && <p className="text-sm text-gris">{p.perfilIncompleto ? "Guardaremos en tu cuenta lo que falte, para no volver a pedírtelo." : "El cambio es solo para este pedido. Los datos de tu cuenta quedan igual."}</p>}
        <div className="flex flex-wrap gap-2">{siguiente()}{igual}</div>
      </form>
    ),
    () => (
      <form onSubmit={enviar(pasoDireccion)} noValidate className="space-y-5">
        {p.direcciones.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="sr-only">Elige una dirección</legend>
            {p.direcciones.map((d) => (
              <label key={d.id} className={cx(opcion, "border-borde")}>
                <input type="radio" name="guardada" checked={elegida === d.id} onChange={() => setElegida(d.id)} className="mt-1 size-5 shrink-0 accent-tinta" />
                <span className="min-w-0 text-[15px]"><strong className="block">{d.etiqueta}</strong>{d.calle} {d.numero}, {d.sector}, {d.nombreMunicipio}{faltan(d) && <span className="block text-gris">Le faltan datos para el envío.</span>}</span>
              </label>
            ))}
            <label className={cx(opcion, "border-borde")}>
              <input type="radio" name="guardada" checked={elegida === "nueva"} onChange={() => setElegida("nueva")} className="mt-0.5 size-5 shrink-0 accent-tinta" />
              <span className="text-[15px] font-semibold">Otra dirección</span>
            </label>
          </fieldset>
        )}
        {(elegida === "nueva" || incompleta) && (
          <>
            <CamposDireccion key={elegida} juyendo={p.juyendo} cobertura={p.cobertura} errores={errores} inicial={escrita ? { ...escrita, latitud: escrita.latitud?.toString(), longitud: escrita.longitud?.toString() } : { municipio: p.municipio }} />
            {p.conCuenta && <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" name="guardar" defaultChecked={guardar} className="size-5 accent-tinta" /> Guardar esta dirección en mi cuenta</label>}
          </>
        )}
        <div className="flex flex-wrap gap-2">{siguiente()}{igual}</div>
      </form>
    ),
    () => q?.zona && (
      <form onSubmit={enviar(() => ir(Math.max(llegado, 3)))} className="space-y-5">
        <div className="flex gap-3 rounded-2xl border border-borde p-4">
          <Truck aria-hidden className="mt-0.5 size-5 shrink-0 animate-llegar" />
          <div className="flex-1 text-[15px]">
            <p className="font-semibold">{METODO_ENVIO[q.zona.metodo]}</p>
            <p className="text-gris">{plazo(q.zona.min, q.zona.max)}</p>
            {q.juyendo && <p className="text-gris">Nuestros envíos los hace la empresa Juyendo.</p>}
            {q.recargoPeso > 0 && <p className="text-gris">Incluye {dinero(q.recargoPeso)} de recargo por peso.</p>}
            {!q.zona.gratis && q.zona.gratisDesde !== null && <p className="text-gris">Te faltan {dinero(q.zona.gratisDesde - q.subtotal + q.descuento)} para el envío gratis.</p>}
          </div>
          <p className="font-titulo font-bold">{q.envio ? dinero(q.envio) : "Gratis"}</p>
        </div>
        {q.juyendo && q.envio > 0 && (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-2xl bg-suave p-4 text-[15px]">
            {([["Flete", q.juyendo.flete], ["Seguro del paquete", q.juyendo.seguro], ["ITBIS del envío", q.juyendo.itbis]] as const).map(([t, v]) => <div key={t} className="contents"><dt>{t}</dt><dd className="text-right">{dinero(v)}</dd></div>)}
            <dt className="font-bold">Total del envío</dt><dd className="text-right font-bold">{dinero(q.juyendo.total)}</dd>
          </dl>
        )}
        {q.juyendo && <p className="text-sm text-gris">Verificamos cada envío antes de entregárselo a Juyendo. Después recibes el número de guía para seguirlo.</p>}
        {siguiente()}
      </form>
    ),
    () => (
      <form onSubmit={enviar(() => (metodo && !noDisponible(metodo) ? ir(4) : setAviso("Elige cómo vas a pagar.")))} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="sr-only">Método de pago</legend>
          {p.metodos.map((m) => {
            const motivo = noDisponible(m.codigo);
            const Icono = ICONO_PAGO[m.codigo] ?? Wallet;
            return (
              <label key={m.codigo} className={cx(opcion, "border-borde", motivo && "cursor-not-allowed bg-suave")}>
                <input type="radio" name="metodo" disabled={Boolean(motivo)} checked={metodo === m.codigo && !motivo} onChange={() => { setMetodo(m.codigo); setAviso(null); }} className="mt-1 size-5 shrink-0 accent-tinta" />
                <span className="min-w-0 flex-1 text-[15px]"><strong className="block">{m.nombre}</strong><span className="text-gris">{motivo ?? m.descripcion}</span></span>
                <Icono aria-hidden className={cx("size-6 shrink-0", motivo && "text-gris")} />
              </label>
            );
          })}
        </fieldset>
        {siguiente()}
      </form>
    ),
    () => q && (
      <div className="space-y-6">
        <form onSubmit={enviar((f) => aplicar(String(f.get("cupon") ?? "").trim()))} noValidate>
          {cupon ? (
            <p className="flex flex-wrap items-center gap-x-3 text-[15px]"><span>Cupón <strong>{cupon.toUpperCase()}</strong> aplicado.</span><button type="button" disabled={cargando} onClick={() => aplicar("")} className="min-h-11 underline underline-offset-4">Quitar cupón</button></p>
          ) : (
            <div className="flex items-start gap-2">
              <div className="flex-1"><CampoForm campo={{ nombre: "cupon", etiqueta: "Cupón", maxLength: 30, autoComplete: "off" }} error={errores.cupon} valor="" /></div>
              <BotonEnviar variante="borde" disabled={cargando} className="mt-[30px]">Aplicar</BotonEnviar>
            </div>
          )}
        </form>
        <form onSubmit={enviar(pasoFinal)} noValidate className="space-y-5">
          <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={conFiscal} onChange={(e) => setConFiscal(e.target.checked)} className="size-5 shrink-0 accent-tinta" /> Necesito comprobante con RNC</label>
          {conFiscal && (
            <div className="space-y-5 rounded-2xl bg-suave p-4">
              <CampoForm campo={{ nombre: "tipo", etiqueta: "Tipo de comprobante", opciones: Object.entries(TIPOS_FISCALES).map(([valor, texto]) => ({ valor, texto })) }} error={errores.tipo} valor="credito_fiscal" />
              <CampoForm campo={{ nombre: "documento", etiqueta: "RNC o cédula", inputMode: "numeric" }} error={errores.documento} valor={p.negocio?.documento ?? ""} />
              <CampoForm campo={{ nombre: "razon", etiqueta: "Razón social", autoComplete: "organization", maxLength: 160 }} error={errores.razon} valor={p.negocio?.razon ?? ""} />
              <p className="text-sm text-gris">Guardaremos tu solicitud. El resumen del pedido no es un comprobante fiscal.</p>
            </div>
          )}
          {respuesta.mensaje && (
            <Aviso tipo="error">{respuesta.mensaje}{respuesta.irAlCarrito && <> <Link href="/carrito" className="font-semibold underline underline-offset-4">Ir al carrito</Link></>}</Aviso>
          )}
          <div className="lg:hidden"><Totales q={q} /></div>
          <BotonEnviar disabled={enviando || cargando} className="w-full">
            {enviando && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            {enviando ? "Creando tu pedido" : `Confirmar pedido por ${dinero(q.total)}`}
          </BotonEnviar>
          <p className="text-sm text-gris">Al confirmar aceptas los <Link href="/ayuda/terminos" className="underline underline-offset-4">términos</Link>.</p>
        </form>
      </div>
    ),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start lg:gap-12">
      <div className="min-w-0 space-y-5">
        <div>
          <p className="flex items-baseline justify-between gap-4 text-[15px]">
            <strong>Paso {paso + 1} de {PASOS.length}</strong>
            <span className="text-gris">{paso < PASOS.length - 1 ? `Sigue: ${PASOS[paso + 1][0]}` : "Revisa y confirma"}</span>
          </p>
          <div aria-hidden className="mt-2 flex gap-1.5">
            {PASOS.map(([nombre], i) => (
              <span key={nombre} className="h-2 flex-1 overflow-hidden rounded-full bg-borde">
                <span className={cx("block h-full origin-left rounded-full transition-[scale,background-color] duration-500 ease-out", i === paso ? "bg-amarillo" : "bg-tinta", i !== paso && i >= llegado && "scale-x-0")} />
              </span>
            ))}
          </div>
        </div>
        <ol ref={lista} id="pasos" className="relative space-y-3">
          {PASOS.map(([nombre, Icono], i) => {
            const actual = i === paso;
            const hecho = !actual && i < llegado;
            return (
              <li key={nombre} aria-current={actual ? "step" : undefined} className={cx("relative rounded-tarjeta border bg-white p-4 transition-[border-color,box-shadow,background-color] duration-300 sm:p-5", actual ? "border-tinta shadow-[0_10px_30px_-12px_rgb(20_18_11/0.25)]" : "border-borde", hecho && !enviando && "hover:border-campo hover:bg-suave")}>
                <div className="flex items-center gap-3">
                  <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-300", actual ? "bg-amarillo" : hecho ? "bg-tinta text-amarillo" : "bg-suave text-gris")}>
                    {hecho ? <Check strokeWidth={3} className="size-5 animate-marca" /> : <Icono className="size-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 ref={actual ? titulo : undefined} tabIndex={-1} className={cx("text-lg font-bold outline-none", !actual && !hecho && "text-gris")}>{nombre}{hecho && <span className="sr-only">, listo</span>}</h2>
                    {hecho && <p className="line-clamp-2 animate-entrar break-words text-[15px] text-gris">{resumenes[i]}</p>}
                  </div>
                  {/* Toda la tarjeta responde al toque. */}
                  {hecho && !enviando && <button type="button" disabled={cargando} onClick={() => ir(i)} aria-label={`${i === 2 ? "Ver" : "Cambiar"} ${nombre.toLowerCase()}`} className="min-h-11 px-1 text-[15px] font-medium underline underline-offset-4 after:absolute after:inset-0 after:rounded-tarjeta focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-offset-2 focus-visible:after:outline-tinta">{i === 2 ? "Ver" : "Cambiar"}</button>}
                </div>
                {actual && (
                  <div ref={cuerpo} className="mt-5 animate-entrar space-y-5">
                    {aviso && <Aviso tipo="error">{aviso}</Aviso>}
                    {contenido[i]()}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <Tarjeta className="min-w-0 space-y-4 lg:sticky lg:top-6">
        <h2 className="text-lg font-bold">Tu compra</h2>
        <ul className="space-y-3">
          {p.lineas.map((l) => {
            const x = q?.lineas[l.id];
            return (
              <li key={l.id} className="flex items-center gap-3 text-[15px]">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-suave">{l.imagen && <Image src={urlArchivo("productos", l.imagen)} alt="" fill sizes="56px" className="object-contain mix-blend-multiply p-1" />}</div>
                <div className="min-w-0 flex-1"><p className="line-clamp-2 font-medium leading-snug">{l.nombre}</p><p className="text-sm text-gris">{l.variante !== "Única" && `${l.variante}. `}{l.cantidad} × {dinero(x?.precio ?? l.precio)}</p></div>
                <p className="font-semibold">{dinero(x?.total ?? l.total)}</p>
              </li>
            );
          })}
        </ul>
        <div className={cx("border-t border-borde pt-4", paso === 4 && "max-lg:hidden")}><Totales q={q ?? p.inicial} pendiente={!q?.zona} /></div>
      </Tarjeta>
    </div>
  );
}
