// La maison à colombages : façade, pignon, grand pan de toit, appentis, poteau, voiture.
import { hasard, svg } from './decor';

const BOIS = '#5B2E26';
const FACADE = 'matrix(1 -.0424 0 1 125 250)'; // 165 × 88
const PIGNON = 'matrix(1 .2167 0 1 65 237)'; // 60 × 88, faîte à (30,-117)
const TOIT = 'matrix(1 -.0424 .235 .972 95 126)'; // 165 × 127, origine au faîte

export const SOL_BATTERIE = { x: 313, y: 331 };

/** dimension du coffre en unités du plateau, pour 1 à 20 kWh */
export function tailleBatterie(kwh: number): { l: number; h: number } {
  const f = Math.sqrt(Math.min(20, Math.max(0.5, kwh)) / 20);
  return { l: 11 + 25 * f, h: 11 + 41 * f };
}
export function jauge(kwh: number): { x: number; y: number; l: number; h: number } {
  const { l, h } = tailleBatterie(kwh);
  return { x: SOL_BATTERIE.x - l / 2 + 3, y: SOL_BATTERIE.y - h + 3, l: l - 6, h: h - 6 };
}

export function placePanneau(i: number): { u: number; w: number } {
  return { u: 15.5 + (i % 6) * 24.3, w: 9 + Math.floor(i / 6) * 35.6 };
}
export function centrePanneaux(nb: number): { x: number; y: number } {
  let u = 0, w = 0;
  const k = Math.max(1, Math.min(18, nb));
  for (let i = 0; i < k; i++) { const p = placePanneau(i); u += p.u + 11; w += p.w + 16.5; }
  u /= k; w /= k;
  return { x: 95 + u + 0.235 * w, y: 126 - 0.0424 * u + 0.972 * w };
}

function fenetre(x: number, y: number, l: number, h: number): string {
  const v = 7;
  const volet = (a: number): string => `<path fill="#1E6F4C" d="M${a} ${y - 1}h${v}v${h + 2}h${-v}z"/><path stroke="#14513A" stroke-width="1" d="M${a + 1.500} ${y + 5}h${v - 3}M${a + 1.500} ${y + 9}h${v - 3}M${a + 1.500} ${y + h - 8}h${v - 3}M${a + 1.500} ${y + h - 4}h${v - 3}"/>`;
  return `${volet(x - v - 1)}${volet(x + l + 1)}<path fill="#FFF4DC" d="M${x - 1} ${y - 1}h${l + 2}v${h + 2}h${-l - 2}z"/><path fill="#3C6C80" d="M${x + 1} ${y + 1}h${l - 2}v${h - 2}h${2 - l}z"/><path fill="#7FB4BC" d="M${x + 1} ${y + 1}h${l - 6}L${x + 1} ${y + h - 6}z"/><path stroke="#FFF4DC" stroke-width="1.500" d="M${x + l / 2} ${y}v${h}M${x} ${y + h * 0.42}h${l}"/>`;
}
function geranium(x: number, y: number, l: number, g: number): string {
  const r = hasard(g);
  let s = `<path fill="#3F8A4C" d="M${x - 2} ${y + 1}q${l / 2 + 2} -8 ${l + 4} 0v3h${-l - 4}z"/>`;
  for (let i = 0; i < l / 2.4; i++) s += `<circle cx="${(x + i * 2.5 + r()).toFixed(1)}" cy="${(y - 1.500 + r() * 4).toFixed(1)}" r="${(1.5 + r() * 0.8).toFixed(1)}" fill="${i % 3 ? '#D92F3A' : '#F2747A'}"/>`;
  return `${s}<path fill="#8A5636" d="M${x - 2} ${y + 3.500}h${l + 4}v4h${-l - 4}z"/>`;
}

function facade(): string {
  const poteaux = [0, 48, 60, 90, 102, 143, 161].map((x) => `<path fill="${BOIS}" d="M${x} 0h4.200v76h-4.200z"/>`).join('');
  const croix = (x: number, l: number): string => `<path stroke="${BOIS}" stroke-width="3" d="M${x} 58L${x + l} 75M${x + l} 58L${x} 75"/>`;
  return `<g transform="${FACADE}">
    <path fill="#FCE5B4" d="M0 0H165V88H0Z"/>
    <path fill="#EFC987" d="M0 0H165V13H0Z"/>
    ${croix(4, 45)}${croix(106, 38)}
    <path stroke="${BOIS}" stroke-width="3" d="M52 4L61 24M52 56L61 36M94 24L103 4M94 36L103 56"/>
    ${poteaux}<path fill="${BOIS}" d="M0 1h165v4.200H0ZM0 54.500h62v4H0ZM93 54.500h72v4H93Z"/>
    <path fill="#D08A72" d="M0 75H165V88H0Z"/><path fill="#B56F5C" d="M0 83H165V88H0Z"/>
    <path stroke="#A9634F" stroke-width="1" d="M14 75V83M34 75V83M50 83V88M24 83V88M108 75V83M128 75V83M118 83V88M146 83V88M152 75V83"/>
    ${fenetre(17, 17, 20, 30)}${fenetre(113, 17, 20, 30)}
    <path fill="#D08A72" d="M61 88V34C61 20 93 20 93 34V88Z"/><path fill="#7A3B22" d="M65 88V36C65 25 89 25 89 36V88Z"/>
    <path fill="#98502C" d="M67 86V37C67 32 71 29.500 76 29V86ZM78 86V29C83 29.500 87 32 87 37V86Z"/>
    <path fill="#3C6C80" d="M69.500 47V39C69.500 36 72 34 74 33.500V47ZM80 47V33.500C82 34 84.500 36 84.500 39V47Z"/><circle cx="80.500" cy="62" r="1.500" fill="#F4B32C"/>
    <path fill="#C9A184" d="M58 88H96V92H58Z"/>
  </g>`;
}

function pignon(): string {
  return `<g transform="${PIGNON}">
    <path fill="#E9B571" d="M0 88V0L21.600 -84.600H38.400L60 0V88Z"/>
    <path stroke="${BOIS}" stroke-width="3.600" fill="none" d="M2 88V0M30 76V-84M58 88V0M0 0H60M8 -32H52M15.500 -60H44.500"/>
    <path stroke="${BOIS}" stroke-width="2.800" fill="none" d="M4 -2L16 -30M56 -2L44 -30M13 -34L20 -58M47 -34L40 -58M4 4L14 14M56 4L46 14M4 72L27 52M56 72L33 52M0 51H60"/>
    <path fill="#B8705C" d="M0 75H60V88H0Z"/><path fill="#9A5847" d="M0 83H60V88H0Z"/>
    ${fenetre(22, 14, 16, 30)}
    <path fill="#FFF4DC" d="M22 -26h16v22h-16z"/><path fill="#3C6C80" d="M24 -24h12v18h-12z"/><path stroke="#FFF4DC" stroke-width="1.500" d="M30 -24v18M24 -16h12"/>
  </g>`;
}

function toiture(): string {
  const r = hasard(12);
  let tuiles = '';
  for (let w = 6; w < 136; w += 6.4) {
    tuiles += `<path d="M${w < 36 ? (17 - w * 0.47).toFixed(1) : 0} ${w}H171" stroke="#A23F20" stroke-width="1" stroke-dasharray="4.600 1.400" stroke-dashoffset="${(w * 2) % 6}"/>`;
    for (let k = 0; k < 5; k++) {
      const u = 14 + Math.floor(r() * 25) * 6;
      tuiles += `<path fill="${r() > 0.5 ? '#E07A45' : '#A9431F'}" d="M${u} ${w}h5v4.200q-2.500 3 -5 0z"/>`;
    }
  }
  return `<path fill="#8E3518" d="M111 124.500L84.500 158L103.600 163Z"/>
    <path stroke="#4A2420" stroke-width="5" stroke-linecap="round" d="M61 247L86 157"/>
    <g transform="${TOIT}"><path fill="#C9582F" d="M16.500 -1H171V136H-4V36Z"/><path fill="#DB6B3A" d="M16.500 -1H171V7H13Z"/>${tuiles}
      <path fill="#B34A26" d="M-4 131H171L174 143H-1Z"/><path fill="#7E2F17" d="M-1 143H174V146H-1Z"/>
      <path stroke="#8E3518" stroke-width="3" fill="none" stroke-linejoin="round" d="M-3 134V36L16.500 -1H171"/></g>`;
}

const CHEMINEE = `<path fill="#C77A5C" d="M225 126V97H238V126Z"/><path fill="#9A5140" d="M238 126V97H245V126Z"/><path fill="#E0A27F" d="M222 93H248V98H222Z"/><path stroke="#9A5140" stroke-width="1" d="M225 104H238M225 111H238M225 118H238M231 98V104M234 104V111M229 111V118"/>`;

/** la cigogne est partie en hiver : la cheminée fume */
const CIGOGNE = `<g><path fill="#8A5636" d="M219 94C221 87 249 87 251 94Z"/><path stroke="#5B2E26" stroke-width="1.300" stroke-linecap="round" d="M217 91L228 93M220 88L232 92M253 90L241 93M250 87L238 92M226 86L236 92"/>
  <path stroke="#D2502B" stroke-width="1.600" d="M234 88V79M238 88V79"/>
  <path fill="#2A2A3C" d="M238 71C246 71 251 76 254 82C247 82 240 81 236 78Z"/>
  <path fill="#FFF9EA" d="M229 60C233 59 234 62 233 66C233 70 240 69 244 73C246 78 240 81 234 80C227 79 227 73 229 68C230 65 229 63 228 62Z"/>
  <path fill="#D2502B" d="M229.500 60.500L215 65L229 64Z"/><circle cx="230.600" cy="61.600" r=".9" fill="#2A2A3C"/></g>`;

const APPENTIS = `<path fill="#4A2A28" d="M288 262L335 274V330L288 333Z"/><path stroke="#6A3E34" stroke-width="1.200" d="M297 265V332M306 267V332M315 269V331M324 271V331"/>
  <path fill="#B98B66" d="M286 331L342 329V334L286 337Z"/>
  <path fill="#8A5636" d="M334 272H339V332H334Z"/><path fill="${BOIS}" d="M337 272H339V332H337Z"/>
  <path fill="#B34A26" d="M285 248L346 268V274L285 257Z"/><path fill="#D8683A" d="M285 248L346 268V270.500L285 251Z"/><path stroke="#8A5636" stroke-width="2.500" d="M334 284L325 271"/>`;

export const POTEAU = { x: 362, y: 186 };
const RESEAU = `<path fill="#7A5138" d="M359.500 176H365V348H359.500Z"/><path fill="#4E3029" d="M363 176H365V348H363Z"/>
  <path fill="#5B2E26" d="M347 184H378V188H347ZM352 196H373V199.500H352Z"/>
  <path fill="#FFF4DC" d="M348 184v-5h4v5zM360 176v-5h4v5zM373 184v-5h4v5z"/><path fill="#26355C" d="M348 180.500h4v1.500h-4zM373 180.500h4v1.500h-4zM360 172.500h4v1.500h-4z"/>
  <path fill="none" stroke="#2A2A3C" stroke-width="1.300" d="M375 179Q384 183 396 180M350 179Q376 192 396 187M362 171Q380 178 396 172M350 179Q318 224 291 238"/>
  <path fill="#2A2A3C" d="M289 236h4v4h-4z"/>`;

export const voiture = `<g><path fill="#3A4A3A" opacity=".38" d="M250 391C270 385 330 385 350 390C346 397 262 398 250 391Z"/>
  <path fill="none" stroke="#2A2A3C" stroke-width="2.200" d="M279 304C268 318 296 340 330 352C338 355 338 360 334 364"/>
  <path fill="#FFF4DC" d="M273 292h11v15h-11z"/><path fill="#1E6F4C" d="M279.500 294l-4 6h3l-1 5l4.500 -6.500h-3z"/>
  <path fill="#E8C24A" d="M255 385C251 380 252 370 257 366C264 362 272 362 276 360C283 350 288 347 299 347H317C327 347 331 352 335 361C343 363 347 367 347 375C347 380 347 383 344 385Z"/>
  <path fill="#C79A2B" d="M253 376H347C347 380 347 383 344 385H255C253 383 253 380 253 376Z"/>
  <path fill="#FFF4DC" d="M285 350C289 347.500 293 347 299 347H317C322 347 325.500 348.500 328 351Z"/>
  <path fill="#2F5468" d="M280 361C285 353.500 289 352 297 352H303V361ZM307 352H317C324 352 327 355 330 361H307Z"/><path fill="#8FC3C6" d="M284 361C288 355 291 353.500 296 353.500L290 361ZM310 361L315 353H319L314 361Z"/>
  <path stroke="#A67C1E" stroke-width="1" d="M305 362V379M309 366h5"/><path fill="#FFF4DC" d="M253.500 370h5v4.500h-6z"/><path fill="#D2502B" d="M342 368h4.500l.5 5h-5z"/>
  <path fill="#1E6F4C" d="M332 362h5v4h-5z"/>
  <circle cx="273" cy="384" r="8.500" fill="#2A2A3C"/><circle cx="273" cy="384" r="4" fill="#FFF4DC"/><circle cx="328" cy="384" r="8.500" fill="#2A2A3C"/><circle cx="328" cy="384" r="4" fill="#FFF4DC"/></g>`;

export const boitier = `<g><path stroke="#2A2A3C" stroke-width="1.800" stroke-linecap="round" d="M279 268V253"/><circle cx="279" cy="252" r="2.800" fill="#F4B32C" stroke="#2A2A3C" stroke-width="1"/>
  <path fill="none" stroke="#2A2A3C" stroke-width="4.200" stroke-linecap="round" d="M274 256Q271.500 252 274 248M284 256Q286.500 252 284 248M269.500 259Q265 252 269.500 245M288.500 259Q293 252 288.500 245"/><path fill="none" stroke="#FFF4DC" stroke-width="2" stroke-linecap="round" d="M274 256Q271.500 252 274 248M284 256Q286.500 252 284 248M269.500 259Q265 252 269.500 245M288.500 259Q293 252 288.500 245"/>
  <path fill="#2A2A3C" d="M270 267.500h18v21h-18z"/><path fill="#FFF4DC" d="M271.500 269h15v18h-15z"/><path fill="#1E6F4C" d="M273.500 271h11v7h-11z"/><path stroke="#F4B32C" stroke-width="1.400" fill="none" d="M274.500 276.500l2.500 -3l2 2l4 -3.500"/><circle cx="275.500" cy="283" r="1.500" fill="#D2502B"/><circle cx="280" cy="283" r="1.500" fill="#F4B32C"/><circle cx="284" cy="283" r="1.200" fill="#1E6F4C"/></g>`;

/** Un tilleul derrière la maison, à droite : petit, il dépasse à peine ; grand, il couvre le bout du toit. */
export function arbre(grand: boolean): string {
  const place = grand ? 'translate(300 332)' : 'translate(312 332) scale(.62)';
  return `<g class="sc-objet"><g transform="${place}">
    <path fill="#5B2E26" d="M-7 0L-5 -120H5L8 0Z"/><path fill="#3E2020" d="M2 0L1 -120H5L8 0Z"/>
    <g class="sc-ete"><path fill="#2F7A4B" d="M-44 -138C-58 -160 -42 -184 -24 -186C-20 -212 14 -220 24 -200C46 -202 56 -176 46 -160C58 -140 44 -116 22 -118C6 -106 -14 -108 -20 -118C-34 -116 -46 -126 -44 -138Z"/>
      <path fill="#1C5A3A" d="M46 -160C58 -140 44 -116 22 -118C6 -106 -14 -108 -20 -118C-2 -120 10 -124 18 -134C34 -138 44 -148 46 -160Z"/>
      <path fill="#57A05B" d="M-36 -156C-38 -170 -28 -178 -18 -176C-14 -194 6 -202 14 -192C2 -190 -2 -182 -4 -172C-18 -174 -26 -168 -36 -156ZM12 -172c6 -8 16 -8 20 -2c-8 0 -14 2 -20 2zM-26 -138c6 -8 16 -8 20 -2c-8 0 -14 2 -20 2z"/></g>
    <g class="sc-hiver"><path fill="none" stroke="#5B2E26" stroke-width="4.500" stroke-linecap="round" d="M0 -116L-22 -152M0 -116L20 -156M0 -116V-176M-22 -152L-38 -160M-22 -152L-24 -178M20 -156L40 -160M20 -156L22 -186M0 -150L-10 -192M0 -150L10 -198"/>
      <path fill="none" stroke="#FFFCF2" stroke-width="2" stroke-linecap="round" d="M-3 -121L-24 -154M3 -121L18 -157M-24 -155L-38 -163M21 -159L40 -163"/></g>
  </g></g>`;
}
/** Son ombre, posée sur les panneaux. */
export const OMBRAGE = `<g transform="${TOIT}"><path fill="#1B2A3C" opacity=".42" d="M171 4V122C160 130 146 122 140 112C124 116 112 102 116 88C100 80 100 58 114 50C112 32 128 18 142 22C148 8 160 2 171 4Z"/></g>`;

export const climatiseur = `<g><path fill="#1C1420" opacity=".4" d="M146 336h32v4h-32z"/><path fill="#5B2E26" d="M149 333h4v5h-4zM170 333h4v5h-4z"/>
  <path fill="#C9D2CC" d="M146 313h32v21h-32z"/><path fill="#FFF9EA" d="M146 313h32v17h-32z"/><circle cx="157" cy="322.500" r="7" fill="#26355C"/><circle cx="157" cy="322.500" r="2" fill="#FFF4DC"/>
  <path stroke="#9CCFD0" stroke-width="1.600" stroke-linecap="round" d="M157 317.500v2.500M157 325v2.500M152 322.500h2.500M159.500 322.500h2.500"/><path stroke="#8A9A94" stroke-width="1.300" d="M168 318h7M168 321.500h7M168 325h7"/></g>`;

export const velos = `<g><path fill="#3A4A3A" opacity=".35" d="M66 388C78 384 122 384 132 387C122 392 78 393 66 388Z"/>
  <g fill="none" stroke="#2A2A3C" stroke-width="2.200"><circle cx="80" cy="377" r="10.500"/><circle cx="117" cy="377" r="10.500"/></g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"><path stroke="#D2502B" d="M80 377L90 359H109L98 377H80M90 359L98 377M109 359L117 377"/><path stroke="#2A2A3C" d="M109 359L107 351H114M86.500 354.500H94M90 359L89 355"/></g>
  <path fill="#1E6F4C" stroke="#2A2A3C" stroke-width=".8" d="M94 363.500l8 .5l-3.500 7.500l-3.500 -3z"/><circle cx="98" cy="377" r="2.800" fill="#F4B32C"/><circle cx="80" cy="377" r="1.800" fill="#2A2A3C"/><circle cx="117" cy="377" r="1.800" fill="#2A2A3C"/></g>`;

export function panneau(i: number): string {
  const { u, w } = placePanneau(i);
  return `<g transform="${TOIT} translate(${u.toFixed(1)} ${w.toFixed(1)})"><g class="sc-objet"><path fill="#5E2412" opacity=".6" d="M2.500 3h22.600v33.400H2.500z"/><path fill="#E9EEE6" d="M0 0h22.600v33.400H0z"/><path fill="#223A6B" d="M1.200 1.200h20.200v31H1.200z"/><path fill="#3F64A0" d="M1.200 1.200h12L1.200 20z"/><path stroke="#8FB0CF" stroke-width=".7" d="M8 1.200v31M14.700 1.200v31M1.200 9h20.200M1.200 16.700h20.200M1.200 24.400h20.200"/></g></g>`;
}

export function coffre(kwh: number): string {
  const { l, h } = tailleBatterie(kwh);
  const x = SOL_BATTERIE.x - l / 2, y = SOL_BATTERIE.y - h;
  const j = jauge(kwh);
  return `<g class="sc-objet"><path fill="#1C1420" opacity=".55" d="M${x + 3} ${y + 3}h${l}v${h - 2}h${-l}z"/>
    <path fill="#FFF4DC" d="M${SOL_BATTERIE.x - l * 0.2} ${y - 3.500}h${l * 0.4}v4h${-l * 0.4}z"/>
    <rect x="${x}" y="${y}" width="${l}" height="${h}" rx="2.500" fill="#FFF4DC"/><rect x="${j.x}" y="${j.y}" width="${j.l}" height="${j.h}" fill="#173A32"/></g>`;
}

export const NEIGE = `<g transform="${TOIT}"><path fill="#FFFCF2" d="M16.500 -3H171V136H-4V36Z"/><path fill="#DCE7EA" d="M171 118C150 112 130 124 104 119S50 112 -4 121V136H171Z"/><path fill="#FFFCF2" d="M-6 129H174V141C168 149 162 140 152 143C144 147 138 140 126 143C116 149 108 140 94 143C84 147 76 141 62 144C52 149 44 140 30 143C20 147 10 142 -4 145Z"/><path fill="#C4D5DC" d="M-4 143C10 142 20 147 30 143L30 145.500C20 149 10 144 -4 147ZM62 144C76 141 84 147 94 143V145C84 149 76 143 62 146Z"/></g>
  <path fill="#E6EEEE" d="M111 122L84 157L103.600 162Z"/><path stroke="#FFFCF2" stroke-width="4" stroke-linecap="round" d="M59.500 244L84 156"/>
  <path fill="#FFFCF2" d="M220 94C222 87 248 87 250 94C246 97 240 93 235 95C230 97 225 94 220 94Z"/>
  <path fill="#FFFCF2" d="M284 246L347 266.500V270C340 273 334 266 326 267C316 266 308 258 300 259C294 258 290 254 284 255Z"/>
  <path fill="#FFFCF2" d="M346 185q16 -6 33 0v-2.500q-16 -5 -33 0z"/>
  <g transform="${FACADE}"><path fill="#FFFCF2" d="M14 48q13 -5 26 0v3h-26zM110 48q13 -5 26 0v3h-26z"/><path fill="#FFFCF2" d="M-4 90C20 82 40 86 58 86V93H-4ZM96 86C120 82 146 86 168 88V92H96Z"/></g>`;

export const FLEURS = `<g transform="${FACADE}">${geranium(15, 47, 24, 4)}${geranium(111, 47, 24, 9)}</g><g transform="${PIGNON}">${geranium(20, 44, 20, 15)}${geranium(22, -5, 16, 18)}</g>
  <path fill="#3F8A4C" d="M70 338C72 328 84 328 88 334C94 328 106 334 106 344Z"/><g fill="#D92F3A"><circle cx="76" cy="333" r="2.200"/><circle cx="84" cy="336" r="2.200"/><circle cx="92" cy="334" r="2.200"/><circle cx="99" cy="339" r="2.200"/><circle cx="80" cy="339" r="1.800"/></g>`;

/** maison complète, ordre de peinture compris ; les trous sont remplis par l'appel à reglerMaison */
export function maison(sapinEte: string, sapinHiver: string): string {
  return svg(`
    <path class="sc-ombre" fill="#2B4A3A" opacity=".3" d="M66 325L125 341L290 334L342 333L372 350L300 360L150 366L92 350Z"/>
    <g class="sc-ete">${sapinEte}</g><g class="sc-hiver">${sapinHiver}</g>
    <g data-lot="arbre"><g>${arbre(false)}</g></g>
    ${CHEMINEE}<g class="sc-ete">${CIGOGNE}</g>
    ${pignon()}${facade()}${APPENTIS}
    <path fill="#8A4A2C" opacity=".45" d="M125 250L291 243V256L125 270Z"/>
    ${toiture()}<g class="sc-ete">${FLEURS}</g><g class="sc-hiver">${NEIGE}</g>
    ${RESEAU}
    <g data-lot="panneaux"></g><g data-lot="ombrage" class="sc-ombrage"></g><g data-lot="clim"></g><g data-lot="batterie"></g><g data-lot="pilotage"></g><g data-lot="velo"></g><g data-lot="voiture"></g>`, 'sc-maison');
}

export const SILHOUETTE_MAISON = `<path d="M111 122L84 155L58 249L65 325L125 341L290 334L342 333V276L347 270V266L302 252L266 117Z"/><path d="M222 126V93H248V126ZM359.500 171H365V350H359.500ZM347 179H378V188H347Z"/>`;

const vitre = (x: number, y: number, l: number, h: number): string =>
  `<path fill="#FFD467" d="M${x} ${y}h${l}v${h}h${-l}z"/><path fill="#FFF0B8" d="M${x} ${y + h * 0.45}h${l}v${h * 0.55}h${-l}z"/><path stroke="#8A4A2C" stroke-width="1.400" d="M${x + l / 2} ${y}v${h}M${x} ${y + h * 0.4}h${l}"/>`;
export const LUMIERES = `<g transform="${FACADE}"><path fill="#FFC44D" opacity=".28" d="M6 6h42v52H6zM102 6h42v52H102z"/>${vitre(18, 18, 18, 28)}${vitre(114, 18, 18, 28)}<path fill="#FFD467" d="M69.500 47V39C69.500 36 72 34 74 33.500V47ZM80 47V33.500C82 34 84.500 36 84.500 39V47Z"/><path fill="#FFC44D" opacity=".3" d="M62 92H93L112 124H48Z"/></g>
  <g transform="${PIGNON}"><path fill="#FFC44D" opacity=".25" d="M12 6h36v46H12z"/>${vitre(23, 15, 14, 28)}${vitre(24, -24, 12, 18)}</g>
  <g fill="#FFD467"><path d="M303 235h3v3h-3zM312 238h3v3h-3zM334 235h3v3h-3zM345 239h2.500v2.500h-2.500zM319.600 217h2.800v5h-2.800z"/></g>`;
