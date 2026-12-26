import './scene.css';
import type { Bilan, Meteo, Saison } from '../moteur/types';
import type { Lecture, Scene, VueMaison } from './types';
import { ciel, etoiles, hasard, H, L, nuage, sapin, SILHOUETTE_TERRAIN, svg, terrain } from './decor';
import { arbre, boitier, climatiseur, coffre, jauge, LUMIERES, maison, OMBRAGE, panneau, placePanneau, SILHOUETTE_MAISON, SOL_BATTERIE, velos, voiture } from './maison';
import { FORMES, NOMS, preparerVolees, trace, type NomFlux, type Volee } from './flux';

export { FORMES as FORMES_FLUX } from './flux';

/** début de chaque période dans la journée, de 0 à 1 */
const BORNES = [0, 0.25, 0.53, 0.76, 1];
const TRAJET = 0.15;
const MATIN = 0.07;
const GOUTTE = 17;

const borner = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const doux = (a: number, b: number, t: number): number => { const x = borner((t - a) / (b - a)); return x * x * (3 - 2 * x); };

function voile(teinte: string, extra: string): string {
  return svg(`<g fill="${teinte}">${SILHOUETTE_TERRAIN}${SILHOUETTE_MAISON}</g>${extra}`);
}
function precipitations(hiver: boolean): string {
  // une tuile répétée verticalement : le calque entier glisse, rien d'autre ne bouge
  const r = hasard(hiver ? 31 : 17);
  let s = '';
  for (let i = 0; i < (hiver ? 26 : 30); i++) {
    const x = (r() * 390).toFixed(1), y = 6 + r() * 114;
    s += hiver ? `<circle cx="${x}" cy="${y.toFixed(1)}" r="${(1.1 + r() * 1.5).toFixed(1)}" fill="#FFFCF2"/>`
      : `<path stroke="#EAF3F2" stroke-width="1.300" stroke-linecap="round" opacity=".75" d="M${x} ${y.toFixed(1)}l-2.500 9"/>`;
  }
  return Array.from({ length: 6 }, (_, i) => `<svg viewBox="0 0 390 126" style="top:${(i * 18.75).toFixed(2)}%">${s}</svg>`).join('');
}
function grain(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  if (!g) return '';
  const img = g.createImageData(160, 160);
  const r = hasard(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r(), clair = v > 0.5;
    img.data[i] = clair ? 255 : 60; img.data[i + 1] = clair ? 244 : 40; img.data[i + 2] = clair ? 220 : 50;
    img.data[i + 3] = Math.abs(v - 0.5) > 0.32 ? r() * 46 : 0;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

const rayons = Array.from({ length: 16 }, (_, i) => `<path fill="#FFE08A" transform="rotate(${i * 22.5} 60 60)" d="${i % 2 ? 'M56.500 22L60 9L63.500 22Z' : 'M55.500 24L60 2L64.500 24Z'}"/>`).join('');
const SOLEIL = `<svg viewBox="0 0 120 120"><g>${rayons}</g><circle cx="60" cy="60" r="33" fill="#FFE9A8"/><circle cx="60" cy="60" r="26" fill="#F4B32C"/><path fill="#FFCB4E" d="M60 34A26 26 0 0 0 40 76C36 58 46 42 68 35.500A26 26 0 0 0 60 34Z"/></svg>`;
const LUNE = '<svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="22" fill="#4A5C8A" opacity=".55"/><path fill="#FFF4DC" d="M29 9A16 16 0 1 0 40 33A14 14 0 0 1 29 9Z"/></svg>';

export function creerScene(hote: HTMLElement): Scene {
  const racine = document.createElement('div');
  racine.className = 'sc-racine';
  racine.setAttribute('aria-hidden', 'true');
  racine.dataset.saison = 'ete';
  racine.dataset.meteo = 'soleil';
  const nuages = (t: [string, string], places: [number, number, number][]): string =>
    svg(places.map(([x, y, e]) => `<g transform="translate(${x} ${y})">${nuage(t, e)}</g>`).join(''));
  const vol = (cle: string, l: number, h: number, contenu: string, classe = ''): string =>
    `<div data-c="${cle}" class="sc-vol ${classe}" style="width:${(l / L) * 100}%;height:${(h / H) * 100}%">${contenu}</div>`;
  const bouffee = '<div class="sc-vol sc-bouffee" style="left:55.500%;top:16.500%;width:9.200%;height:6.900%"><svg viewBox="0 0 26 21"><path fill="#FFFCF2" stroke="#B9C8CE" stroke-width=".8" d="M3 15C-1 9 5 4 9 6C11 0 20 1 20 7C27 8 26 18 19 18C14 22 6 21 3 15Z"/><path fill="#C9D6DA" d="M3 15C8 18 12 13 16 16C20 17 23 15 24.500 12C25 16 22 18 19 18C14 22 6 21 3 15Z"/></svg></div>';

  racine.innerHTML = `<div class="sc-plateau">
    <div class="sc-ete">${ciel(['#6DB9C6', '#8CCACD', '#AEDACF', '#D3E6CB', '#F1EDC8', '#FFF1CC'])}</div>
    <div class="sc-hiver">${ciel(['#A9CBD9', '#BFD8E0', '#D2E3E5', '#E3EBE6', '#F1EFE2', '#FAF1DD'])}</div>
    <div data-c="cielMatin" class="sc-lum">${ciel(['#9FC4CB', '#CBC8BF', '#EFBFA5', '#F6AE92', '#FAC69B', '#FFE0A8'])}</div>
    <div data-c="cielSoir" class="sc-lum">${ciel(['#5B6C93', '#96768F', '#D97B6B', '#F08F55', '#F8AE4E', '#FFD27A'])}</div>
    <div class="sc-meteo sc-m-gris">${ciel(['#93A5AB', '#A2B1B4', '#B2BEBD', '#C2C9C3', '#D0D2C8', '#DAD8CB'])}</div>
    <div data-c="cielNuit" class="sc-lum">${ciel(['#17213F', '#1D2A4E', '#26355C', '#31446F', '#40567F', '#546A8C'], etoiles())}</div>
    ${vol('lune', 50, 50, LUNE, 'sc-lum sc-anime')}
    ${vol('soleil', 120, 120, SOLEIL, 'sc-lum sc-anime')}
    <div data-c="nuages" class="sc-lum">
      <div class="sc-meteo sc-m-soleil"><div class="sc-derive">${nuages(['#FFF9EA', '#E9E3CE'], [[24, 96, 0.55], [300, 62, 0.62]])}</div></div>
      <div class="sc-meteo sc-m-nuages"><div class="sc-derive sc-lent">${nuages(['#F3EEDD', '#CBD3CC'], [[-26, 62, 0.95], [250, 96, 0.95], [120, 26, 0.8]])}</div><div class="sc-derive">${nuages(['#FFF9EA', '#D5DBD2'], [[30, 22, 1.05], [286, 38, 1.2], [150, 66, 0.9]])}</div></div>
      <div class="sc-meteo sc-m-gris"><div class="sc-derive sc-lent">${nuages(['#8D9CA3', '#76868F'], [[-30, 20, 1.6], [94, 4, 1.5], [240, 14, 1.8]])}</div><div class="sc-derive">${nuages(['#A9B4B6', '#8B999F'], [[-20, 72, 1.3], [84, 50, 1.25], [214, 58, 1.1], [296, 76, 1.35]])}</div></div>
    </div>
    <div class="sc-ete">${terrain('ete')}</div><div class="sc-hiver">${terrain('hiver')}</div>
    <div class="sc-hiver sc-fumee">${bouffee.repeat(3)}</div>
    ${maison(sapin(false), sapin(true))}
    <div class="sc-meteo sc-m-gris" style="--o:1">${svg(`<g fill="#6F8088" opacity=".24">${SILHOUETTE_TERRAIN}${SILHOUETTE_MAISON}</g>`)}</div>
    <div data-c="voileMatin" class="sc-lum">${voile('#F08C6E', '<path fill="#6B3A4A" opacity=".55" d="M125 262L290 255V333L125 340ZM125 341L290 334L342 333L388 356L330 366L190 362Z"/>')}</div>
    <div data-c="voileSoir" class="sc-lum">${voile('#F07A2E', '<path fill="#4A2350" opacity=".7" d="M65 248L88 157L103 163L125 262V340L65 325ZM65 325L125 341L250 336L150 372L30 366L-10 344Z"/>')}</div>
    <div data-c="voileNuit" class="sc-lum">${voile('#1B2850', '')}</div>
    <div class="sc-meteo sc-m-gris"><div class="sc-ete"><div class="sc-pluie">${precipitations(false)}</div></div><div class="sc-hiver"><div class="sc-pluie">${precipitations(true)}</div></div></div>
    <div data-c="lumieres" class="sc-lum">${svg(LUMIERES)}</div>
    <div class="sc-grain" data-c="grain"></div>
    <div data-c="jauge" class="sc-vol"></div>
    <div data-c="traits" class="sc-vol" style="width:100%;height:100%"></div>
    ${svg(NOMS.map((nom) => `<g class="sc-rail" data-rail="${nom}" opacity="0"><path fill="none" stroke="#2A2A3C" stroke-opacity=".32" stroke-width="5.500" stroke-linecap="round"/><path fill="none" stroke="${FORMES[nom].couleur === '#26355C' ? '#A9BBE6' : nom === 'batterieVersMaison' ? '#7CC79A' : FORMES[nom].couleur}" stroke-width="2.800" stroke-linecap="round" stroke-dasharray="1 6"/></g>`).join(''))}
    <div data-c="gouttes"></div><div data-c="eclats"></div>
  </div>`;
  hote.appendChild(racine);

  const c = (cle: string): HTMLElement => racine.querySelector<HTMLElement>(`[data-c="${cle}"]`)!;
  const lot = (cle: string): SVGGElement => racine.querySelector<SVGGElement>(`[data-lot="${cle}"]`)!;
  c('grain').style.backgroundImage = `url(${grain()})`;
  const calques = {
    cielMatin: c('cielMatin'), cielSoir: c('cielSoir'), cielNuit: c('cielNuit'), voileMatin: c('voileMatin'), voileSoir: c('voileSoir'),
    voileNuit: c('voileNuit'), lumieres: c('lumieres'), nuages: c('nuages'), soleil: c('soleil'), lune: c('lune'),
  };
  const elJauge = c('jauge'), elTraits = c('traits'), elGouttes = c('gouttes'), elEclats = c('eclats');
  elJauge.style.transformOrigin = '50% 100%';

  const opacites = new Map<HTMLElement, number>();
  function opacite(el: HTMLElement, v: number): void {
    const o = Math.round(v * 200) / 200;
    if (opacites.get(el) === o) return;
    opacites.set(el, o);
    el.style.opacity = String(o);
    el.style.visibility = o === 0 ? 'hidden' : 'visible';
  }

  let vue: VueMaison = { panneaux: 0, batterie: 0, pilotage: false, voiture: false };
  let saison: Saison = 'ete';
  let meteo: Meteo = 'soleil';
  let stock = 0;
  let detruite = false;

  // ---------- lumière du jour ----------
  function ambiance(t: number): void {
    opacite(calques.cielMatin, 1 - doux(0.05, 0.24, t));
    opacite(calques.cielSoir, doux(0.5, 0.66, t));
    opacite(calques.cielNuit, doux(0.74, 0.85, t));
    opacite(calques.voileMatin, (saison === 'hiver' ? 0.17 : 0.2) * (1 - doux(0.04, 0.24, t)));
    opacite(calques.voileSoir, 0.3 * doux(0.5, 0.68, t) * (1 - doux(0.75, 0.86, t)));
    opacite(calques.voileNuit, 0.66 * doux(0.73, 0.86, t));
    const lampeMatin = saison === 'hiver' ? 0.85 * (1 - doux(0.08, 0.2, t)) : 0;
    opacite(calques.lumieres, Math.max(lampeMatin, doux(0.66, 0.8, t)));
    opacite(calques.nuages, 1 - 0.22 * doux(0.5, 0.66, t) - 0.56 * doux(0.74, 0.85, t));
    const s = t / 0.79; // le soleil se couche juste avant la nuit
    const arc = Math.sin(Math.PI * borner(s));
    const x = 22 + 346 * s, y = 196 - (saison === 'ete' ? 146 : 118) * arc;
    calques.soleil.style.transform = `translate(${(((x - 60) / 120) * 100).toFixed(2)}%,${(((y - 60) / 120) * 100).toFixed(2)}%) rotate(${(s * 60).toFixed(1)}deg)`;
    opacite(calques.soleil, (meteo === 'soleil' ? 1 : meteo === 'nuages' ? 0.92 : 0.16) * (1 - doux(0.76, 0.82, t)));
    const m = doux(0.76, 1, t);
    calques.lune.style.transform = `translate(${((68 + 14 * m) / 50 * 100).toFixed(2)}%,${((132 - 92 * m) / 50 * 100).toFixed(2)}%)`;
    opacite(calques.lune, meteo === 'gris' ? 0.45 * doux(0.78, 0.88, t) : doux(0.78, 0.86, t));
  }

  function afficherStock(kwh: number): void {
    stock = kwh;
    const r = vue.batterie > 0 ? borner(kwh / vue.batterie) : 0;
    elJauge.style.transform = `scaleY(${r.toFixed(4)})`;
  }

  // ---------- tracés et gouttes ----------
  const points = {} as Record<NomFlux, Float32Array>;
  const PAS = 48;
  function calculerTraces(): void {
    for (const nom of NOMS) {
      const d = trace(nom, vue.panneaux, vue.batterie);
      const g = racine.querySelector<SVGGElement>(`[data-rail="${nom}"]`)!;
      const chemins = g.querySelectorAll('path');
      chemins.forEach((p) => p.setAttribute('d', d));
      const p = chemins[0]!, long = p.getTotalLength();
      const t = new Float32Array((PAS + 1) * 2);
      for (let i = 0; i <= PAS; i++) { const q = p.getPointAtLength((long * i) / PAS); t[i * 2] = q.x; t[i * 2 + 1] = q.y; }
      points[nom] = t;
    }
  }
  const reserve = {} as Record<NomFlux, HTMLElement[]>;
  for (const nom of NOMS) reserve[nom] = [];
  function goutte(nom: NomFlux, i: number): HTMLElement {
    const liste = reserve[nom];
    while (liste.length <= i) {
      const el = document.createElement('div');
      el.className = 'sc-vol sc-anime';
      el.style.cssText = `width:${(GOUTTE / L) * 100}%;height:${(GOUTTE / H) * 100}%;opacity:0;visibility:hidden`;
      el.innerHTML = `<svg viewBox="0 0 16 16">${FORMES[nom].dessin}</svg>`;
      elGouttes.appendChild(el);
      liste.push(el);
    }
    return liste[i]!;
  }
  function placerGoutte(el: HTMLElement, nom: NomFlux, a: number): void {
    const t = points[nom];
    const avance = a + 0.12 * Math.sin(Math.PI * 2 * a) / Math.PI; // départ et arrivée un peu retenus
    const f = Math.min(PAS - 0.001, Math.max(0, avance) * PAS), i = Math.floor(f), r = f - i;
    const x0 = t[i * 2]!, y0 = t[i * 2 + 1]!, x1 = t[i * 2 + 2]!, y1 = t[i * 2 + 3]!;
    const x = x0 + (x1 - x0) * r - GOUTTE / 2, y = y0 + (y1 - y0) * r - GOUTTE / 2;
    const e = Math.min(1, 0.35 + a * 5, 0.35 + (1 - a) * 5);
    const angle = FORMES[nom].oriente ? ` rotate(${Math.round(Math.atan2(y1 - y0, x1 - x0) * 57.3)}deg)` : '';
    el.style.transform = `translate(${((x / GOUTTE) * 100).toFixed(1)}%,${((y / GOUTTE) * 100).toFixed(1)}%)${angle} scale(${e.toFixed(2)})`;
    opacite(el, 1);
  }
  function rangerGouttes(): void {
    for (const nom of NOMS) for (const el of reserve[nom]) opacite(el, 0);
    allumerRails(null);
  }
  function allumerRails(f: Bilan['flux'][number] | null): void {
    for (const nom of NOMS) racine.querySelector(`[data-rail="${nom}"]`)!.setAttribute('opacity', f && f[nom] >= 0.005 ? '.85' : '0');
  }

  // ---------- journée, une seule boucle ----------
  interface Course { b: Bilan; duree: number; ecoule: number; dernier: number; periode: number; volees: (Volee & { base: number; places: number })[]; fixe: boolean; surPeriode?: (p: Bilan['flux'][number]) => void; resoudre: () => void }
  let course: Course | null = null;
  let image = 0;

  function dessiner(k: Course, t: number): void {
    let p = 0;
    while (p < 3 && t >= BORNES[p + 1]!) p++;
    if (p !== k.periode) {
      k.periode = p;
      const f = k.b.flux[p];
      if (f) {
        allumerRails(f);
        k.surPeriode?.(f);
        if (course !== k) return; // l'appelant a pu passer ou détruire
        if (k.fixe) dessinerFixe(k, p);
      }
    }
    if (k.fixe) return;
    ambiance(t);
    const avant = (k.b.flux[(p + 3) % 4] ?? k.b.flux[p])?.stock ?? 0, apres = k.b.flux[p]?.stock ?? 0;
    afficherStock(avant + (apres - avant) * doux(BORNES[p]! + 0.05, BORNES[p + 1]!, t));
    for (const v of k.volees) {
      const rang = Math.floor((t - v.debut) / v.pas);
      for (let s = 0; s < v.places; s++) {
        const el = goutte(v.nom, v.base + s);
        const i = rang - ((((rang - s) % v.places) + v.places) % v.places);
        const a = (t - v.debut - i * v.pas) / TRAJET;
        if (i < 0 || i >= v.nombre || a < 0 || a > 1) opacite(el, 0);
        else placerGoutte(el, v.nom, a);
      }
    }
  }
  /** mouvement réduit : une image arrêtée par période, gouttes posées le long des tracés */
  function dessinerFixe(k: Course, p: number): void {
    ambiance([0.1, 0.4, 0.7, 0.96][p]!);
    afficherStock(k.b.flux[p]?.stock ?? 0);
    for (const nom of NOMS) for (const el of reserve[nom]) opacite(el, 0);
    for (const v of k.volees) {
      if (v.debut < BORNES[p]! || v.debut >= BORNES[p + 1]!) continue;
      const nb = Math.min(6, Math.ceil(v.nombre / 3));
      for (let i = 0; i < nb; i++) placerGoutte(goutte(v.nom, i), v.nom, (i + 0.75) / (nb + 0.5));
    }
  }
  function boucle(maintenant: number): void {
    image = 0;
    const k = course;
    if (!k) return;
    if (k.dernier) k.ecoule += Math.min(120, maintenant - k.dernier); // onglet caché : le temps ne saute pas
    k.dernier = maintenant;
    const t = k.ecoule / k.duree;
    if (t >= 1) { terminer(k); return; }
    dessiner(k, t);
    if (course === k && !image) image = requestAnimationFrame(boucle);
  }
  function terminer(k: Course): void {
    if (course !== k) return;
    course = null;
    if (image) cancelAnimationFrame(image);
    image = 0;
    if (!detruite) {
      rangerGouttes();
      ambiance(1);
      afficherStock(k.b.flux[3]?.stock ?? stock);
    }
    k.resoudre();
  }
  function surVisibilite(): void {
    const cache = document.hidden;
    racine.classList.toggle('sc-cache', cache);
    if (!course) return;
    course.dernier = 0;
    if (cache && image) { cancelAnimationFrame(image); image = 0; }
    else if (!cache && !image) image = requestAnimationFrame(boucle);
  }
  document.addEventListener('visibilitychange', surVisibilite);

  function eclat(x: number, y: number): void {
    const el = document.createElement('div');
    el.className = 'sc-vol sc-eclat';
    el.style.cssText = `width:${(70 / L) * 100}%;height:${(70 / H) * 100}%;left:${((x - 35) / L) * 100}%;top:${((y - 35) / H) * 100}%`;
    el.innerHTML = `<svg viewBox="0 0 70 70">${Array.from({ length: 10 }, (_, i) => `<path fill="${i % 2 ? '#F4B32C' : '#FFF4DC'}" stroke="#2A2A3C" stroke-width=".8" transform="rotate(${i * 36} 35 35)" d="M33 17L35 ${i % 2 ? 6 : 1}L37 17L35 20Z"/>`).join('')}</svg>`;
    el.addEventListener('animationend', () => el.remove());
    elEclats.appendChild(el);
  }

  const reduit = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene: Scene = {
    reglerMaison(m, anime = false) {
      const avant = vue;
      const bouge = anime && !reduit();
      vue = { ...m, panneaux: Math.max(0, Math.min(18, Math.round(m.panneaux))) };
      const poser = (g: SVGGElement, x: number, y: number, retard = 0): void => {
        const objet = g.querySelector<SVGElement>('.sc-objet');
        if (!objet) return;
        objet.style.animationDelay = `${retard}ms`;
        objet.classList.add('sc-pose');
        eclat(x, y);
      };
      if (vue.panneaux !== avant.panneaux) {
        const g = lot('panneaux');
        while (g.children.length > vue.panneaux) g.lastElementChild!.remove();
        const debut = g.children.length;
        for (let i = debut; i < vue.panneaux; i++) {
          g.insertAdjacentHTML('beforeend', panneau(i));
          const { u, w } = placePanneau(i);
          if (bouge) poser(g.lastElementChild as SVGGElement, 95 + u + 11 + 0.235 * (w + 17), 126 - 0.0424 * u + 0.972 * (w + 17), (i - debut) * 90);
        }
      }
      if (vue.batterie !== avant.batterie) {
        const g = lot('batterie');
        g.innerHTML = vue.batterie > 0 ? coffre(vue.batterie) : '';
        const j = jauge(vue.batterie);
        const visible = vue.batterie > 0;
        const cadre = `left:${(j.x / L) * 100}%;top:${(j.y / H) * 100}%;width:${(j.l / L) * 100}%;height:${(j.h / H) * 100}%;`;
        elJauge.style.cssText = `${cadre}transform-origin:50% 100%;background:#57C27D;border-top:2px solid #D6F2A0;box-sizing:border-box;${visible ? '' : 'display:none'}`;
        // un trait tous les 2 kWh, et l'éclair
        let traits = '';
        for (let k = 2; k < vue.batterie; k += 2) { const y = j.y + j.h * (1 - k / vue.batterie); traits += `<path stroke="#FFF4DC" stroke-opacity=".7" stroke-width="1" d="M${j.x} ${y.toFixed(1)}h${(j.l * 0.36).toFixed(1)}"/>`; }
        const e = Math.min(1.5, j.l / 15), ex = SOL_BATTERIE.x, ey = j.y + j.h / 2;
        elTraits.innerHTML = visible ? svg(`${traits}<path transform="translate(${ex} ${ey}) scale(${e.toFixed(2)})" fill="#FFF4DC" d="M1.500 -7L-4 1H-.5L-1.500 7L4 -1.500H.5Z"/>`) : '';
        if (bouge && vue.batterie > avant.batterie) poser(g, SOL_BATTERIE.x, j.y + j.h / 2);
        // un vieillissement léger garde le même niveau affiché
        afficherStock(Math.min(stock, vue.batterie));
      }
      const simple = (cle: 'pilotage' | 'voiture' | 'clim' | 'velo', dessin: string, x: number, y: number): void => {
        if (!vue[cle] === !avant[cle]) return;
        const g = lot(cle);
        g.innerHTML = vue[cle] ? `<g class="sc-objet">${dessin}</g>` : '';
        if (vue[cle] && bouge) poser(g, x, y);
      };
      simple('pilotage', boitier, 279, 276);
      simple('voiture', voiture, 300, 368);
      simple('clim', climatiseur, 162, 322);
      simple('velo', velos, 98, 368);
      if (!vue.arbre !== !avant.arbre) {
        lot('arbre').innerHTML = arbre(!!vue.arbre);
        lot('ombrage').innerHTML = vue.arbre ? OMBRAGE : '';
        if (bouge) lot('arbre').querySelector('.sc-objet')!.classList.add('sc-pousse');
      }
      if (vue.panneaux !== avant.panneaux || vue.batterie !== avant.batterie) calculerTraces();
    },
    reglerMatin(s, prevue) {
      if (course) terminer(course);
      racine.classList.add('sc-fondu');
      saison = s; meteo = prevue;
      racine.dataset.saison = s; racine.dataset.meteo = prevue;
      rangerGouttes();
      ambiance(MATIN);
    },
    jouerJournee(b, o = {}): Lecture {
      if (course) terminer(course);
      let resoudre!: () => void;
      const fini = new Promise<void>((r) => { resoudre = r; });
      if (detruite) { resoudre(); return { fini, passer() {} }; }
      racine.classList.remove('sc-fondu');
      saison = b.saison; meteo = b.meteo;
      racine.dataset.saison = b.saison; racine.dataset.meteo = b.meteo;
      rangerGouttes();
      const libre = {} as Record<NomFlux, number>;
      for (const nom of NOMS) libre[nom] = 0;
      const volees = preparerVolees(b.flux, BORNES, TRAJET).map((v) => {
        const places = Math.min(v.nombre, Math.ceil(TRAJET / v.pas) + 1);
        // deux périodes voisines se chevauchent : chacune a ses propres gouttes
        const base = libre[v.nom];
        libre[v.nom] += places;
        goutte(v.nom, base + places - 1); // créées avant la première image
        return { ...v, places, base };
      });
      const k: Course = {
        b, duree: Math.max(200, o.dureeMs ?? 4000), ecoule: 0, dernier: 0, periode: -1,
        volees, fixe: reduit(), resoudre, ...(o.surPeriode ? { surPeriode: o.surPeriode } : {}),
      };
      course = k;
      if (!document.hidden) image = requestAnimationFrame(boucle);
      return { fini, passer: () => terminer(k) };
    },
    detruire() {
      if (detruite) return;
      detruite = true;
      if (course) terminer(course);
      if (image) cancelAnimationFrame(image);
      document.removeEventListener('visibilitychange', surVisibilite);
      racine.remove();
    },
  };

  calculerTraces();
  ambiance(MATIN);
  return scene;
}
