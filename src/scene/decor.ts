// Décor peint : ciels, Vosges, prés, sapin, village. Tout est dessiné dans un plateau de 390 × 420 unités.
import type { Saison } from '../moteur/types';

export const L = 390;
export const H = 420;

export const svg = (contenu: string, classe = ''): string =>
  `<svg class="sc-calque ${classe}" viewBox="0 0 ${L} ${H}" preserveAspectRatio="xMidYMid slice" focusable="false">${contenu}</svg>`;

/** petit hasard stable, pour que l'affiche soit toujours la même */
export function hasard(graine: number): () => number {
  let s = graine >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const n = (v: number): string => (Math.round(v * 10) / 10).toString();

export function ciel(bandes: string[], extra = ''): string {
  // aplats ondulés, comme des passages de brosse superposés
  const hauteurs = [0, 52, 92, 126, 156, 184];
  const formes = bandes.map((c, i) => {
    if (i === 0) return `<path fill="${c}" d="M0 0H390V420H0Z"/>`;
    const y = hauteurs[i]!;
    const d = i % 2 ? 9 : -8;
    return `<path fill="${c}" d="M0 ${y + d}C70 ${y - d} 120 ${y + d * 1.4} 200 ${y}S330 ${y - d * 1.2} 390 ${y + d * 0.6}V420H0Z"/>`;
  });
  return svg(formes.join('') + extra);
}

export function etoiles(): string {
  const r = hasard(7);
  let s = '';
  for (let i = 0; i < 34; i++) {
    const x = r() * 390, y = 8 + r() * 135, t = 0.7 + r() * 1.1;
    s += `<path fill="#FFF4DC" opacity="${n(0.5 + r() * 0.5)}" d="M${n(x)} ${n(y - t * 1.6)}L${n(x + t * 0.6)} ${n(y)}L${n(x)} ${n(y + t * 1.6)}L${n(x - t * 0.6)} ${n(y)}Z"/>`;
  }
  return s;
}

const CRETE_LOIN = 'M0 170C14 160 26 146 44 143C62 140 74 156 96 160C130 166 150 140 190 138C230 136 252 168 284 164C306 161 318 144 340 143C360 142 374 156 390 164V420H0Z';
const CRETE_MILIEU = 'M0 196C16 190 30 178 52 180C80 183 96 204 130 206H250C280 204 296 182 318 180C346 177 366 190 390 184V420H0Z';

/** lisière de sapins : une suite de dents irrégulières posées sur une courbe */
function foret(x0: number, x1: number, y: (x: number) => number, graine: number): string {
  const r = hasard(graine);
  let d = `M${x0} 420V${n(y(x0))}`;
  let x = x0;
  while (x < x1) {
    const l = 4.5 + r() * 3.5, h = 7 + r() * 8;
    d += `L${n(x + l / 2)} ${n(y(x + l / 2) - h)}L${n(x + l)} ${n(y(x + l))}`;
    x += l;
  }
  return `${d}V420Z`;
}
const yForet = (x: number): number => 214 + 10 * Math.sin(x / 46 + 0.6) - (x > 250 ? (x - 250) * 0.05 : 0);
const FORET = foret(-4, 394, yForet, 21);

interface Teintes {
  loin: string; loinClair: string; milieu: string; milieuClair: string; foret: string; foretClair: string;
  coteau: string; rang: string; pre: string; preClair: string; devant: string; devantClair: string;
  chemin: string; cheminOmbre: string; ombre: string; mur: string; toit: string; chateau: string;
}
const ETE: Teintes = {
  loin: '#8DB9BC', loinClair: '#A5CAC4', milieu: '#5E9C93', milieuClair: '#77AF9B', foret: '#2F6F5B', foretClair: '#3E8265',
  coteau: '#B9C45A', rang: '#6F9440', pre: '#97B84E', preClair: '#B4CB62', devant: '#6F9F43', devantClair: '#86B14C',
  chemin: '#F0CF95', cheminOmbre: '#D9AE72', ombre: '#3F7440', mur: '#F9E2B4', toit: '#C4552F', chateau: '#7A6A78',
};
const HIVER: Teintes = {
  loin: '#B4CAD4', loinClair: '#D3E0E2', milieu: '#8EADBB', milieuClair: '#C4D6DB', foret: '#4B7480', foretClair: '#6C919A',
  coteau: '#E3ECEB', rang: '#9A9A98', pre: '#F4F3EA', preClair: '#FFFCF2', devant: '#DDE8EA', devantClair: '#F1F4EF',
  chemin: '#C9D5D8', cheminOmbre: '#AFC1C8', ombre: '#A9C0CC', mur: '#F2DDB4', toit: '#EFF3EF', chateau: '#7F8495',
};

function chateau(c: string): string {
  // ruine perchée, clin d'œil aux châteaux des Vosges
  return `<path fill="${c}" d="M30 146V134H33V131H36V134H38V126H40V123H42V126H44V123H46V126H47V136H52V132H55V136H58V147C48 141 40 141 30 146Z"/>`;
}

function village(t: Teintes, hiver: boolean): string {
  const maison = (x: number, y: number, l: number, h: number, toit: string): string =>
    `<path fill="${t.mur}" d="M${x} ${y}H${x + l}V${y - h}H${x}Z"/><path fill="${toit}" d="M${x - 1.5} ${y - h + 0.5}L${x + l * 0.3} ${y - h - 7}H${x + l * 0.75}L${x + l + 1.5} ${y - h + 0.5}Z"/>`;
  const rouge = hiver ? '#EEF2EE' : '#C4552F', brun = hiver ? '#DFE8E9' : '#A8431F';
  return `<g>${maison(301, 240, 12, 7, brun)}${maison(330, 240, 13, 7, rouge)}${maison(341, 243, 11, 6, brun)}
    <path fill="${t.mur}" d="M317 241V212H325V241Z"/><path fill="#D9B884" d="M322 241V212H325V241Z"/>
    <path fill="${hiver ? '#5F7F80' : '#1E6F4C'}" d="M315.5 213C317 208 319 207 319.6 203C319.8 201 320.6 200 321 192C321.4 200 322.2 201 322.4 203C323 207 325 208 326.5 213Z"/>
    <path fill="#2A2A3C" d="M319.6 217H322.4V222H319.6Z"/>${maison(309, 243, 14, 7, rouge)}</g>`;
}

function rangs(t: Teintes, hiver: boolean): string {
  // coteau de vigne : les rangs filent vers le haut
  let s = '';
  for (let i = 0; i < 9; i++) {
    const xb = 268 + i * 17, xh = 296 + i * 10.5;
    const yh = 243 - Math.max(0, 7 - Math.abs(i - 4) * 1.2);
    s += `<path d="M${xb} 316Q${n((xb + xh) / 2 - 4)} 278 ${n(xh)} ${n(yh)}" stroke="${t.rang}" stroke-width="${hiver ? 1.6 : 4}" fill="none" stroke-linecap="round" stroke-dasharray="${hiver ? '1 4' : '6 2.4'}"/>`;
  }
  return s;
}

export function terrain(saison: Saison): string {
  const hiver = saison === 'hiver';
  const t = hiver ? HIVER : ETE;
  const r = hasard(hiver ? 5 : 3);
  let brins = '';
  for (let i = 0; i < 46; i++) {
    const x = r() * 390, y = 352 + r() * 66;
    if (x > 158 + (420 - y) * 0.3 && x < 246 - (420 - y) * 0.1) continue;
    const h = 3 + r() * 4;
    brins += hiver
      ? (i % 3 ? '' : `<path d="M${n(x)} ${n(y)}q${n(h)} -2 ${n(h * 2.4)} 0" stroke="#B9CDD6" stroke-width="1.6" fill="none" stroke-linecap="round"/>`)
      : `<path fill="${i % 3 ? '#4E8537' : '#A9C95C'}" d="M${n(x)} ${n(y)}l-2.6 ${n(-h)}l3 ${n(h * 0.5)}l1 ${n(-h * 1.3)}l1.4 ${n(h * 1.2)}l3 ${n(-h * 0.7)}l-2 ${n(h)}Z"/>`;
  }
  let fleurs = '';
  if (!hiver) {
    const lieux: [number, number, number][] = [[14, 392, 1.2], [29, 402, 1.5], [46, 388, 1.1], [62, 401, 1.3], [84, 393, 1], [105, 404, 1.3], [126, 391, 0.95], [8, 374, 0.9], [262, 404, 1.2], [352, 398, 1.2], [372, 385, 1], [330, 407, 1.3]];
    fleurs = lieux.map(([x, y, e], i) => i % 3 === 2
      ? `<g transform="translate(${x} ${y}) scale(${e})"><path stroke="#3F7440" stroke-width="1.2" d="M0 0V9"/><path fill="#FFF4DC" d="M0 -4L1.3 -1.3L4 0L1.3 1.3L0 4L-1.3 1.3L-4 0L-1.3 -1.3Z"/><circle r="1.4" fill="#F4B32C"/></g>`
      : `<g transform="translate(${x} ${y}) scale(${e})"><path stroke="#3F7440" stroke-width="1.2" d="M0 0V10"/><path fill="#D2502B" d="M-4.4 -1C-4 -5 -1 -4.4 0 -3C1 -4.4 4 -5 4.4 -1C4 3 -4 3 -4.4 -1Z"/><path fill="#2A2A3C" d="M-1.2 -.6h2.4v1.8h-2.4z"/></g>`).join('');
  }
  // clôture de bois au premier plan gauche
  let cloture = '';
  for (let i = 0; i < 7; i++) {
    const x = -6 + i * 18, y = 372 - i * 2.4;
    cloture += `<path fill="#8A5636" d="M${x} ${n(y)}V${n(y - 21)}L${x + 2.8} ${n(y - 25)}L${x + 5.6} ${n(y - 21)}V${n(y)}Z"/><path fill="#5B2E26" d="M${x + 3.6} ${n(y)}V${n(y - 24)}L${x + 5.6} ${n(y - 21)}V${n(y)}Z"/>${hiver ? `<path fill="#FFFCF2" d="M${x - 0.8} ${n(y - 20)}Q${x + 2.8} ${n(y - 29)} ${x + 6.4} ${n(y - 20)}Z"/>` : ''}`;
  }
  const lisses = `<path d="M-8 361L110 345.500M-8 369L110 353.500" stroke="#A56B43" stroke-width="3.400"/>${hiver ? '<path d="M-8 359L110 343.500" stroke="#FFFCF2" stroke-width="2"/>' : ''}`;
  return svg(`
    <path fill="${t.loin}" d="${CRETE_LOIN}"/>
    <path fill="${t.loinClair}" d="M44 143C62 140 74 156 96 160C76 164 66 152 44 156C32 159 20 170 0 178V170C14 160 26 146 44 143ZM340 143C360 142 374 156 390 164V172C372 162 360 152 344 154C330 156 318 166 300 170C312 160 322 144 340 143Z"/>
    ${chateau(t.chateau)}
    <path fill="${t.milieu}" d="${CRETE_MILIEU}"/>
    <path fill="${t.milieuClair}" d="M52 180C80 183 96 204 130 206C98 210 82 192 56 192C36 192 20 204 0 208V196C16 190 30 178 52 180ZM318 180C346 177 366 190 390 184V194C366 200 346 188 322 191C306 193 292 204 276 208C290 198 302 182 318 180Z"/>
    <path fill="${t.foret}" d="${FORET}"/>
    <path fill="${t.foretClair}" d="M0 240C30 226 60 232 100 236V300H0Z"/>
    <path fill="${t.coteau}" d="M230 268C270 240 300 234 330 235C355 236 375 240 390 246V420H230Z"/>
    ${rangs(t, hiver)}${village(t, hiver)}
    <path fill="${t.preClair}" d="M0 262C30 250 60 254 110 268V340H0Z"/>
    <path fill="${t.pre}" d="M0 288C36 276 70 292 120 296H270C310 292 350 300 390 292V420H0Z"/>
    <path fill="${t.preClair}" d="M0 288C36 276 70 292 120 296C84 300 50 290 0 302ZM390 292C350 300 330 294 300 294C330 302 360 306 390 302Z"/>
    <path fill="${t.devantClair}" d="M0 350C60 338 120 346 190 344S330 336 390 346V420H0Z"/>
    <path fill="${t.chemin}" d="M186 334H214C214 350 222 366 236 384C246 398 250 408 252 424H142C150 404 164 388 174 372C182 358 186 346 186 334Z"/>
    <path fill="${t.cheminOmbre}" d="M186 334H193C193 348 189 362 180 378C170 394 160 406 155 424H142C150 404 164 388 174 372C182 358 186 346 186 334Z"/>
    <path fill="${t.devant}" d="M0 382C50 372 104 376 150 398C146 406 144 414 142 424H0ZM390 380C350 384 296 388 248 402C250 410 252 416 252 424H390Z"/>
    ${brins}${lisses}${cloture}${fleurs}`);
}

export function sapin(hiver: boolean): string {
  // cinq étages, arête nette entre lumière et ombre
  const etages: [number, number, number][] = [[178, 216, 11], [198, 246, 17], [224, 278, 22], [252, 308, 26], [280, 336, 30]];
  const cx = 31;
  let s = `<path fill="#5B2E26" d="M27 330H36V349H27Z"/><path fill="#3E2020" d="M32 330H36V349H32Z"/>`;
  for (const [h, b, l] of etages.slice().reverse()) {
    s += `<path fill="#2B8059" d="M${cx} ${h}L${cx - l * 0.55} ${b - 12}L${cx - l * 0.42} ${b - 11}L${cx - l} ${b}L${cx - l * 0.5} ${b - 3}L${cx - l * 0.25} ${b + 3}L${cx} ${b - 1}Z"/>
      <path fill="#175239" d="M${cx} ${h}L${cx + l * 0.55} ${b - 12}L${cx + l * 0.42} ${b - 11}L${cx + l} ${b}L${cx + l * 0.55} ${b - 3}L${cx + l * 0.28} ${b + 3}L${cx} ${b - 1}Z"/>`;
    if (hiver) s += `<path fill="#FFFCF2" d="M${cx} ${h - 1}L${cx - l * 0.55} ${b - 12}L${cx - l * 0.42} ${b - 11}L${cx - l} ${b}C${cx - l * 0.7} ${b - 10} ${cx - l * 0.3} ${b - 8} ${cx - l * 0.2} ${b - 18}C${cx} ${b - 14} ${cx + l * 0.1} ${b - 20} ${cx + l * 0.34} ${b - 16}Z"/><path fill="#BCD0DA" d="M${cx} ${h}L${cx + l * 0.34} ${b - 16}C${cx + l * 0.2} ${b - 22} ${cx + 2} ${b - 18} ${cx} ${b - 20}Z"/>`;
  }
  return s;
}

export const SILHOUETTE_TERRAIN = `<path d="${CRETE_LOIN}"/><path d="M30 146V134H33V131H36V134H38V126H40V123H47V136H52V132H55V136H58V147Z"/><path d="M31 178L4 336H61Z"/>`;

export function nuage(teintes: [string, string], e = 1): string {
  return `<g transform="scale(${e})"><path fill="${teintes[0]}" d="M4 32C-3 22 8 13 18 16C20 4 40 0 48 11C60 3 77 10 76 21C88 19 94 32 84 36C60 40 24 40 4 32Z"/><path fill="${teintes[1]}" d="M4 32C2 29 1 26 2 23C14 32 26 24 36 29C50 34 62 24 76 29C82 30 86 28 88 27C90 31 88 34.500 84 36C60 40 24 40 4 32Z"/></g>`;
}
