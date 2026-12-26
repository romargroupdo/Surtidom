// Copia el ayudante del mapa a public/. Asi se sirve desde la propia tienda y no desde otro sitio.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/mapa", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/mapa/obrero.mjs");
