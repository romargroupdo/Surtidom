import Image from "next/image";
import Link from "next/link";
import { Trazo } from "@/components/logo";
import { Flechas } from "./flechas";
import { cx } from "@/components/ui/basicos";
import { banners } from "@/lib/catalogo";
import { urlArchivo } from "@/lib/sitio";

export async function CarruselBanners() {
  const lista = await banners();
  if (!lista.length) return null;
  return (
    <section aria-label="Destacados">
      <ul id="destacados" className="sin-barra relative -mx-4 flex snap-x motion-safe:scroll-smooth snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 lg:mx-0 lg:scroll-px-0 lg:gap-6 lg:px-0">
        {lista.map((b, i) => {
          const negro = b.tone === "negro";
          return (
            <li key={b.id} className={cx("relative w-[86%] max-w-md shrink-0 snap-start overflow-hidden rounded-banner p-6 lg:w-[calc(50%-0.75rem)] lg:max-w-none lg:p-10", negro ? "sobre-negro bg-tinta text-white" : "bg-amarillo")}>
              {b.image_path ? (
                <div className="absolute -right-6 top-1/2 size-40 sm:size-56 -translate-y-1/2 lg:right-0 lg:size-52 xl:right-2 xl:size-72">
                  <Image src={urlArchivo("banners", b.image_path)} alt="" fill sizes="(min-width: 1280px) 288px, (min-width: 640px) 224px, 160px" loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} className="object-contain" />
                </div>
              ) : (
                <svg viewBox="0 0 120 120" aria-hidden className="absolute -right-8 top-1/2 size-44 sm:size-52 -translate-y-1/2 lg:right-2 lg:size-48 xl:right-4 xl:size-64">
                  <Trazo color={negro ? "#FFD21F" : "#14120B"} />
                </svg>
              )}
              <div className="relative flex min-h-44 max-w-[56%] flex-col items-start lg:min-h-52">
                <h2 className={cx("text-2xl font-extrabold leading-tight tracking-tight lg:text-4xl", negro && "text-amarillo")}>{b.title}</h2>
                {b.body && <p className="mt-2 text-[15px]">{b.body}</p>}
                {b.is_example && <p className="mt-2 text-sm font-semibold">EJEMPLO</p>}
                {b.button_label && (
                  <Link href={b.link} className={cx("mt-5 inline-flex min-h-11 items-center rounded-full px-5 text-[15px] font-semibold", negro ? "bg-amarillo text-tinta" : "bg-tinta text-white")}>
                    {b.button_label}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {/* En computadora caben dos; en pantalla angosta con ratón, uno. */}
      {lista.length > 1 && <Flechas lista="destacados" className={cx("hidden pointer-fine:max-lg:flex", lista.length > 2 && "lg:flex")} />}
    </section>
  );
}
