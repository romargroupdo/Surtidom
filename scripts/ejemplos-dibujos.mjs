// Ilustraciones propias para los productos de ejemplo (sin marcas ni fotos de terceros).
const T = "#14120B", A = "#FFD21F";
const defs = `<defs>
<linearGradient id="n" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a473c"/><stop offset=".45" stop-color="#25231b"/><stop offset="1" stop-color="#0d0c07"/></linearGradient>
<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d6cc"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d8a80"/><stop offset=".5" stop-color="#f1efe8"/><stop offset="1" stop-color="#8d8a80"/></linearGradient>
<linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#b9c6c9" stop-opacity=".55"/></linearGradient>
<radialGradient id="s"><stop offset="0" stop-color="#14120B" stop-opacity=".32"/><stop offset="1" stop-color="#14120B" stop-opacity="0"/></radialGradient></defs>`;
const sombra = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx * 0.12}" fill="url(#s)"/>`;
const rayo = (x, y, e = 1, c = A) => `<path transform="translate(${x} ${y}) scale(${e})" d="M10-48L-26 8H-4L-12 48L26-10H4Z" fill="${c}"/>`;
const en = (x, y, e, c) => `<g transform="translate(${x} ${y}) scale(${e})">${c}</g>`;
const puertoC = (x, y, c = "#000") => `<rect x="${x - 34}" y="${y - 11}" width="68" height="22" rx="11" fill="${c}" stroke="#8d8a80" stroke-width="4"/>`;

const cargador = (blanco, puertos = 1) => `${sombra(400, 672, 210)}
<rect x="318" y="120" width="34" height="110" rx="6" fill="url(#m)"/><rect x="448" y="120" width="34" height="110" rx="6" fill="url(#m)"/>
<rect x="250" y="205" width="300" height="440" rx="58" fill="url(#${blanco ? "b" : "n"})" stroke="${blanco ? "#c9c5b8" : T}" stroke-width="3"/>
<path d="M285 262Q285 235 315 235H400" stroke="#fff" stroke-opacity=".35" stroke-width="7" fill="none" stroke-linecap="round"/>
${rayo(400, 385, 1.35, blanco ? T : A)}${puertos === 1 ? puertoC(400, 565) : puertoC(400, 535) + puertoC(400, 588)}`;

const cable = (c1, c2, usbA) => {
  const d = "M205 330C205 700 640 700 625 440C612 240 300 250 312 440C322 590 560 590 545 450C535 360 400 360 408 450C415 520 500 500 500 450";
  const punta = (x, y, a) => `<rect x="${x - 27}" y="${y}" width="54" height="118" rx="14" fill="url(#n)"/>${a
    ? `<rect x="${x - 25}" y="${y - 66}" width="50" height="68" rx="3" fill="url(#m)"/><rect x="${x - 14}" y="${y - 48}" width="10" height="12" fill="${T}"/><rect x="${x + 4}" y="${y - 48}" width="10" height="12" fill="${T}"/>`
    : `<rect x="${x - 17}" y="${y - 48}" width="34" height="52" rx="10" fill="url(#m)"/>`}`;
  const d2 = "M205 330C205 720 650 700 640 460C630 250 595 330 595 330";
  return `${sombra(410, 690, 250)}
  ${[d.replace(/C535.*/, ""), d2].slice(1).map((x) => `<path d="${x}" fill="none" stroke="${T}" stroke-width="34" stroke-linecap="round"/><path d="${x}" fill="none" stroke="${c1}" stroke-width="28" stroke-linecap="round"/><path d="${x}" fill="none" stroke="${c2}" stroke-width="28" stroke-dasharray="9 11"/>`).join("")}
  <ellipse cx="415" cy="500" rx="150" ry="135" fill="none" stroke="${T}" stroke-width="34"/><ellipse cx="415" cy="500" rx="150" ry="135" fill="none" stroke="${c1}" stroke-width="28"/><ellipse cx="415" cy="500" rx="150" ry="135" fill="none" stroke="${c2}" stroke-width="28" stroke-dasharray="9 11"/>
  ${punta(205, 215, usbA)}${punta(595, 215, false)}`;
};
const protector = `${sombra(400, 715, 190)}<rect x="235" y="90" width="330" height="610" rx="62" fill="url(#v)" stroke="#8fa0a4" stroke-width="10"/>
<rect x="255" y="110" width="290" height="570" rx="46" fill="none" stroke="#fff" stroke-width="6"/>
<rect x="272" y="128" width="128" height="140" rx="36" fill="#fff" stroke="#8fa0a4" stroke-width="7"/><circle cx="318" cy="175" r="24" fill="#dfe6e7" stroke="#8fa0a4" stroke-width="6"/><circle cx="354" cy="224" r="24" fill="#dfe6e7" stroke="#8fa0a4" stroke-width="6"/>
<path d="M300 600L500 330M350 640L520 410" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".8"/>`;
const vidrio = `${sombra(410, 715, 220)}<g transform="rotate(-7 400 400)"><rect x="280" y="110" width="300" height="580" rx="44" fill="url(#n)"/></g>
<g transform="rotate(5 400 400)"><rect x="235" y="95" width="300" height="580" rx="44" fill="url(#v)" stroke="#8fa0a4" stroke-width="7"/><rect x="345" y="118" width="80" height="16" rx="8" fill="#8fa0a4"/>
<path d="M275 560L480 260M320 620L500 360" stroke="#fff" stroke-width="18" stroke-linecap="round" opacity=".9"/></g>`;
const inalambricos = (blanco) => {
  const f = `url(#${blanco ? "b" : "n"})`, b = blanco ? "#c9c5b8" : T;
  const aud = (x, r) => `<g transform="translate(${x} 215) rotate(${r})"><rect x="-19" y="0" width="38" height="150" rx="19" fill="${f}" stroke="${b}" stroke-width="3"/><ellipse cx="0" cy="0" rx="56" ry="50" fill="${f}" stroke="${b}" stroke-width="3"/><ellipse cx="${r > 0 ? -34 : 34}" cy="4" rx="24" ry="30" fill="${blanco ? "#a9a598" : "#5a574b"}"/><circle cx="0" cy="132" r="6" fill="${A}"/></g>`;
  return `${sombra(400, 680, 240)}${aud(300, 10)}${aud(500, -10)}<rect x="205" y="350" width="390" height="300" rx="110" fill="${f}" stroke="${b}" stroke-width="3"/><path d="M207 462H593" stroke="${blanco ? "#b5b1a4" : "#000"}" stroke-width="5"/><circle cx="400" cy="505" r="9" fill="${A}"/><path d="M255 420Q262 380 310 376H400" stroke="#fff" stroke-opacity=".4" stroke-width="8" fill="none" stroke-linecap="round"/>`;
};
const conCable = `${sombra(400, 700, 210)}<path d="M285 250C285 470 400 420 400 540M515 250C515 470 400 420 400 540M400 530V640" fill="none" stroke="${T}" stroke-width="15" stroke-linecap="round"/>
${[[285, 14], [515, -14]].map(([x, r]) => `<g transform="translate(${x} 205) rotate(${r})"><rect x="-17" y="10" width="34" height="96" rx="15" fill="url(#n)"/><circle r="50" fill="url(#n)"/><circle r="26" fill="${A}"/></g>`).join("")}
<rect x="378" y="500" width="44" height="66" rx="14" fill="url(#n)"/><rect x="374" y="600" width="52" height="66" rx="13" fill="url(#n)"/><rect x="384" y="662" width="32" height="34" rx="8" fill="url(#m)"/>`;
const carro = (espiral) => `${sombra(400, 710, 160)}<rect x="376" y="${espiral ? 640 : 652}" width="48" height="46" rx="14" fill="url(#m)"/>
<path d="M318 360H482L462 655H338Z" fill="url(#n)"/><path d="M322 470L300 510V560L332 575M478 470L500 510V560L468 575" fill="none" stroke="url(#m)" stroke-width="16"/>
<rect x="290" y="175" width="220" height="200" rx="46" fill="url(#n)" stroke="${T}" stroke-width="3"/><rect x="290" y="330" width="220" height="16" fill="${A}"/>
<rect x="328" y="212" width="144" height="34" rx="7" fill="#000" stroke="#8d8a80" stroke-width="4"/>${puertoC(400, 288)}${rayo(400, 500, 0.95)}
${espiral ? `<path d="M508 270C620 270 560 360 640 360S560 440 640 440 560 520 640 520 600 600 640 620" fill="none" stroke="${T}" stroke-width="18" stroke-linecap="round"/><rect x="618" y="610" width="46" height="70" rx="12" fill="url(#n)"/><rect x="626" y="676" width="30" height="34" rx="8" fill="url(#m)"/>` : ""}`;

const am = [A, T], ne = ["#3a372d", "#6b675c"];
const dibujos = {
  "cargador-20-negro": cargador(false), "cargador-20-blanco": cargador(true), "cargador-45": cargador(false, 2),
  "cable-trenzado": cable(...am), "cable-usb-a": cable(...ne, true),
  protector, vidrio, "inalambricos-negro": inalambricos(false), "inalambricos-blanco": inalambricos(true), "con-cable": conCable,
  carro: carro(false), "carro-cable": carro(true),
  "combo-carga": en(-70, 40, 0.86, cargador(false)) + en(290, 190, 0.66, cable(...am)),
  "combo-carro": en(-60, 40, 0.86, carro(false)) + en(270, 190, 0.66, cable(...am)),
};
export const svg = Object.fromEntries(Object.entries(dibujos).map(([k, v]) =>
  [k, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="1000" height="1000">${defs}${v}</svg>`]));
