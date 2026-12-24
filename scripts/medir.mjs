// npm run medir [-- https://tu-tienda.com]: velocidad en un celular modesto con 4G lento (150 ms, 1.6 Mbps, procesador 4 veces más lento).
// Sin dirección mide la versión compilada en esta PC (necesita npm run build). Meta: LCP menor de 2.5 s y CLS menor de 0.1.
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const externa = process.argv[2], base = externa ?? "http://localhost:3101";
const RUTAS = ["/", "/categorias/cables", "/buscar?q=cargador", "/producto/cable-usb-c-trenzado", "/carrito", "/entrar"];
const VUELTAS = 3;
const servidor = externa ? null : spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3101"], { stdio: "ignore" });
const mediana = (l) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)];
let navegador;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(`${base}/robots.txt`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  navegador = await chromium.launch({ channel: "msedge" });
  const visita = async (ruta, lenta) => {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "es-DO", serviceWorkers: "block" });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    let bytes = 0, js = 0; const tipos = new Map();
    await cdp.send("Network.enable");
    cdp.on("Network.responseReceived", (e) => tipos.set(e.requestId, e.type));
    cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; if (tipos.get(e.requestId) === "Script") js += e.encodedDataLength; });
    if (lenta) {
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    }
    await page.addInitScript(() => {
      window.__m = { lcp: 0, que: "", cls: 0, tbt: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__m.lcp = e.startTime; window.__m.que = `${e.element?.tagName ?? ""} ${(e.element?.innerText || e.url || "").slice(-45).replace(/\s+/g, " ")}`; } }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.tbt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
    });
    const r = await page.goto(base + ruta, { waitUntil: "load" });
    if (!r?.ok()) throw new Error(`${ruta} respondió ${r?.status()}`);
    await page.waitForTimeout(lenta ? 1200 : 300);
    const m = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; return { ...window.__m, ttfb: n.responseStart, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0 }; });
    await ctx.close();
    return { ...m, bytes, js };
  };
  for (const r of RUTAS) await visita(r, false); // la primera visita prepara las imágenes; se mide lo que ve el resto
  let mal = false;
  for (const ruta of RUTAS) {
    const v = [];
    for (let i = 0; i < VUELTAS; i++) v.push(await visita(ruta, true));
    const s = (k) => (mediana(v.map((x) => x[k])) / 1000).toFixed(2);
    const lcp = mediana(v.map((x) => x.lcp)), cls = Math.max(...v.map((x) => x.cls));
    if (lcp >= 2500 || cls >= 0.1) mal = true;
    console.log(`${ruta.padEnd(32)} LCP ${s("lcp")} s  FCP ${s("fcp")} s  respuesta ${s("ttfb")} s  CLS ${cls.toFixed(3)}  bloqueo ${Math.round(mediana(v.map((x) => x.tbt)))} ms  total ${Math.round(v[0].bytes / 1024)} KB (JS ${Math.round(v[0].js / 1024)} KB)  [${v[0].que}]`);
  }
  console.log(mal ? "Hay páginas fuera de la meta." : "Todas cumplen la meta.");
  if (mal) process.exitCode = 1;
} finally {
  await navegador?.close();
  servidor?.kill();
}
