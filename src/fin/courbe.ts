// Courbe du compte sur 20 ans, en SVG, sans bibliothèque.
import type { Achat } from '../moteur/types';
import { eurosSignes, entier, listeAchats, NOMS_ACHATS, nomDuPoint, type Resume } from './textes';

const NB_POINTS = 40;
const GOUTTIERE = 63; // place des montants, à gauche
const DROITE = 14;
const HAUT = 12;
const HAUTEUR = 252;
const PICTO = 24;

/** Pictos de 24 × 24, reconnaissables à leur forme seule. */
export function picto(a: Achat): string {
  if (a === 'panneau' || a === 'kit') {
    return '<path d="M5.5 4h13L23 18H1z" fill="var(--fin-nuit)" stroke="var(--fin-creme)" stroke-width="3" paint-order="stroke" stroke-linejoin="round"/>'
      + '<path d="M3.4 11h17.2M9.8 4 8.4 18M14.2 4l1.4 14" stroke="var(--fin-soleil)" stroke-width="1.6" fill="none"/><path d="M12 18v4" stroke="var(--fin-encre)" stroke-width="2.4"/>';
  }
  if (a === 'batterie') {
    return '<path d="M9 1.5h6V5h4v17H5V5h4z" fill="var(--fin-sapin)" stroke="var(--fin-creme)" stroke-width="3" paint-order="stroke" stroke-linejoin="round"/>'
      + '<path d="M12 9v8M8 13h8" stroke="var(--fin-creme)" stroke-width="2.4"/>';
  }
  if (a === 'thermo') {
    return '<path d="M6 5q0-3 6-3t6 3v14q0 3-6 3t-6-3z" fill="var(--fin-rose)" stroke="var(--fin-encre)" stroke-width="2"/><path d="M12 7q-5 6-2 9 3 2 4.500-1 1-3-2.500-8z" fill="var(--fin-tuile)"/>';
  }
  if (a !== 'pilotage') {
    // entretien et remplacements : une clé
    return '<circle cx="12" cy="12" r="10.5" fill="var(--fin-ciel)" stroke="var(--fin-encre)" stroke-width="2"/>'
      + '<path d="M16.500 6.500a4 4 0 0 0-4.700 5.300l-5 5 1.900 1.900 5-5a4 4 0 0 0 5.200-4.800l-2.500 2-2-2z" fill="var(--fin-encre)"/>';
  }
  return '<circle cx="12" cy="12" r="10.5" fill="var(--fin-soleil)" stroke="var(--fin-encre)" stroke-width="2"/>'
    + '<path d="M12 12 17 6.5" stroke="var(--fin-encre)" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4" fill="var(--fin-encre)"/>'
    + '<path d="M5 14.5h1.6M17.4 14.5H19" stroke="var(--fin-encre)" stroke-width="1.8"/>';
}

function pas(etendue: number): number {
  for (const p of [100, 200, 500, 1000, 2000, 5000, 10000, 20000]) if (etendue / p <= 5) return p;
  return 50000;
}

interface Boite { x: number; y: number; l: number; h: number }
const touche = (a: Boite, b: Boite): boolean => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;

interface Groupe { points: number[]; types: Map<Achat, number>; x: number }

/** Réunit les achats trop proches pour être dessinés côte à côte. */
function grouper(achats: Resume['achats'], X: (p: number) => number): Groupe[] {
  let groupes: Groupe[] = achats.map((a) => ({ points: [a.point], types: new Map([[a.achat, 1]]), x: X(a.point) }));
  const largeur = (g: Groupe) => ([...g.types.values()].some((n) => n > 1) ? PICTO + 20 : PICTO + 3);
  for (let i = 0; i < groupes.length - 1;) {
    const a = groupes[i];
    const b = groupes[i + 1];
    if (b.x - a.x >= (largeur(a) + largeur(b)) / 2) { i++; continue; }
    const types = new Map(a.types);
    b.types.forEach((n, t) => types.set(t, (types.get(t) ?? 0) + n));
    const points = [...a.points, ...b.points];
    const g = { points, types, x: (X(points[0]) + X(points[points.length - 1])) / 2 };
    groupes = [...groupes.slice(0, i), g, ...groupes.slice(i + 2)];
    i = Math.max(0, i - 1);
  }
  return groupes;
}

export function creerCourbe(hote: HTMLElement, r: Resume, bonneBrute: number[]): void {
  // La bonne stratégie peut être donnée avec ou sans son point de départ : même maison, même départ.
  const bonne = bonneBrute.length > NB_POINTS ? bonneBrute : bonneBrute.length ? [r.comptes[0], ...bonneBrute] : [];

  const lecture = document.createElement('div');
  lecture.className = 'fin-lecture';
  const zone = document.createElement('div');
  zone.className = 'fin-trace';
  zone.tabIndex = 0;
  zone.setAttribute('role', 'slider');
  zone.setAttribute('aria-label', 'Lire le compte à une date');
  zone.setAttribute('aria-valuemin', '0');
  zone.setAttribute('aria-valuemax', String(r.comptes.length - 1));
  const legende = document.createElement('p');
  legende.className = 'fin-legende';
  const achats = listeAchats(r);
  legende.innerHTML = achats.length
    ? `<span>Tes achats :</span>${achats.map(({ achat, fois }) => `<span class="fin-legende-item"><svg viewBox="0 0 24 24" aria-hidden="true">${picto(achat)}</svg>${NOMS_ACHATS[achat][0]}${fois > 1 ? `, ${fois} fois` : ''}</span>`).join('')}`
    : '<span>Aucun achat pendant ces 20 ans.</span>';
  hote.append(lecture, zone, legende);

  let choisi: number | null = null;
  let X = (p: number): number => p;
  let Y = (v: number): number => v;
  let curseur: SVGGElement | null = null;

  function montrer(p: number | null): void {
    choisi = p;
    const i = p ?? r.comptes.length - 1;
    zone.setAttribute('aria-valuenow', String(i));
    const du = r.achats.filter((a) => a.point === i).map((a) => NOMS_ACHATS[a.achat][0]);
    const texte = `${nomDuPoint(i)} : toi ${eurosSignes(r.comptes[i])}${bonne[i] === undefined ? '' : `, bonne stratégie ${eurosSignes(bonne[i])}`}${du.length ? `, achat ${du.join(', ')}` : ''}`;
    zone.setAttribute('aria-valuetext', texte);
    if (p === null) {
      lecture.innerHTML = '<p class="fin-aide">Glisse ton doigt sur la courbe.</p>';
      if (curseur) curseur.style.display = 'none';
      return;
    }
    lecture.innerHTML = `<p class="fin-date">${nomDuPoint(i)}${du.length ? ` <span>achat : ${du.join(', ')}</span>` : ''}</p>`
      + `<p class="fin-valeurs"><span><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M1 4h20" class="${r.comptes[i] < 0 ? 'fin-trait-rouge' : 'fin-trait-vert'}"/></svg>toi <b>${eurosSignes(r.comptes[i])}</b></span>`
      + (bonne[i] === undefined ? '' : `<span><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M1 4h20" class="fin-trait-bonne"/></svg>bonne stratégie <b>${eurosSignes(bonne[i])}</b></span>`) + '</p>';
    if (!curseur) return;
    curseur.style.display = '';
    curseur.innerHTML = `<path d="M${X(i)} ${HAUT}V${HAUT + HAUTEUR}" class="fin-fil"/>`
      + (bonne[i] === undefined ? '' : `<circle cx="${X(i)}" cy="${Y(bonne[i])}" r="4.5" class="fin-point-bonne"/>`)
      + `<circle cx="${X(i)}" cy="${Y(r.comptes[i])}" r="6.5" class="fin-point-toi"/>`;
  }

  function dessiner(anime: boolean): void {
    const L = Math.max(280, zone.clientWidth || 390);
    const x1 = L - DROITE;
    const bas = HAUT + HAUTEUR;
    const toutes = [...r.comptes, ...bonne, 0];
    const mini = Math.min(...toutes);
    const maxi = Math.max(...toutes);
    const marge = Math.max(200, (maxi - mini) * 0.09);
    const y0 = mini - marge;
    const y1 = maxi + marge;
    X = (p) => GOUTTIERE + (p / NB_POINTS) * (x1 - GOUTTIERE);
    Y = (v) => bas - ((v - y0) / (y1 - y0)) * HAUTEUR;
    const zero = Y(0);
    const chemin = (v: number[]) => v.map((c, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(c).toFixed(1)}`).join('');

    // repères
    const p = pas(y1 - y0);
    let grille = '';
    for (let v = Math.ceil(y0 / p) * p; v <= y1; v += p) {
      const n = entier(v);
      if (n === 0) continue;
      grille += `<path d="M${GOUTTIERE} ${Y(v)}H${x1}" class="fin-grille"/>`;
      if (Math.abs(Y(v) - zero) > 13) grille += `<text x="${GOUTTIERE - 6}" y="${Y(v) + 4}" text-anchor="end" class="fin-axe">${eurosSignes(v).slice(0, -2)}</text>`;
    }

    // achats : une rangée sous la courbe, les voisins sont empilés ou comptés
    const groupes = grouper(r.achats, X);
    const etages = groupes.reduce((m, g) => Math.max(m, g.types.size), 0);
    const rail = bas + 30;
    const yAnnees = bas + 18;
    let marques = '';
    for (const g of groupes) {
      for (const pt of g.points) {
        marques += `<path d="M${X(pt)} ${Y(r.comptes[pt])}V${rail}" class="fin-tige"/>`;
      }
      const [a, b] = [X(g.points[0]), X(g.points[g.points.length - 1])];
      if (b > a) marques += `<path d="M${a} ${rail}H${b}" class="fin-accolade"/>`;
      let k = 0;
      g.types.forEach((n, t) => {
        const l = PICTO + (n > 1 ? 17 : 0);
        const gx = Math.min(Math.max(g.x - l / 2, 2), L - l - 2);
        const gy = rail + 4 + k * (PICTO + 2);
        marques += `<g transform="translate(${gx} ${gy})">${picto(t)}${n > 1 ? `<text x="${PICTO + 2}" y="17" class="fin-fois">×${n}</text>` : ''}</g>`;
        k++;
      });
    }
    const points = r.achats.map((a) => `<circle cx="${X(a.point)}" cy="${Y(r.comptes[a.point])}" r="4" class="fin-point-achat"/>`).join('');

    // étiquettes posées directement dans le tracé, là où elles ne coupent aucune courbe
    const posees: Boite[] = [];
    const tiges = r.achats.map((a) => ({ x: X(a.point), y: Y(r.comptes[a.point]), l: 1, h: HAUTEUR }));
    const cotes = [r.comptes, bonne].flatMap((v) => v.slice(1).flatMap((c, i) => [0, 0.34, 0.67, 1].map((t) => ({ x: X(i + t), y: Y(v[i] + (c - v[i]) * t) }))));
    const poser = (texte: string, corps: number, essais: { x: number; y: number; ancre: 'start' | 'middle' | 'end' }[], classe: string): string => {
      const l = texte.length * corps * 0.56;
      // d'abord loin de tout, sinon en travers d'une tige d'achat, qui reste lisible derrière le texte
      for (const obstacles of tiges.length ? [tiges, []] : [[]]) for (const e of essais) {
        const boite = { x: e.ancre === 'start' ? e.x : e.ancre === 'end' ? e.x - l : e.x - l / 2, y: e.y - corps * 0.85, l, h: corps * 1.15 };
        const dedans = boite.x >= GOUTTIERE + 2 && boite.x + l <= x1 + 6 && boite.y >= HAUT && boite.y + boite.h <= bas;
        const surZero = boite.y - 2 < zero && boite.y + boite.h + 1 > zero;
        const large = { x: boite.x - 3, y: boite.y - 3, l: l + 6, h: boite.h + 6 };
        if (!dedans || surZero || obstacles.some((q) => touche(q, large)) || posees.some((q) => touche(q, large)) || cotes.some((c) => touche({ x: c.x, y: c.y, l: 0.1, h: 0.1 }, large))) continue;
        posees.push(boite);
        return `<text x="${e.x}" y="${e.y}" text-anchor="${e.ancre}" class="${classe}" font-size="${corps}">${texte}</text>`;
      }
      // rien de libre : pas d'étiquette plutôt qu'une courbe coupée, la légende dit déjà quel trait est lequel
      return '';
    };
    const surLigne = (v: number[], autre: number[]) => {
      const essais: { x: number; y: number; ancre: 'start' | 'middle' | 'end'; note: number }[] = [];
      for (let i = 6; i < v.length; i++) {
        const dessus = autre[i] === undefined || v[i] >= autre[i];
        const ecart = autre[i] === undefined ? 0 : Math.min(60, Math.abs(Y(v[i]) - Y(autre[i])));
        for (const d of [10, 15, 21, 28, 36]) {
          essais.push({ x: X(i), y: Y(v[i]) + (dessus ? -d : d + 10), ancre: 'middle', note: ecart - d * 2.5 });
          essais.push({ x: X(i), y: Y(v[i]) + (dessus ? d + 10 : -d), ancre: 'middle', note: ecart - d * 2.5 - 30 });
        }
        // pente forte : l'étiquette se met à côté de la ligne
        for (const d of [10, 16, 24]) {
          essais.push({ x: X(i) - d, y: Y(v[i]) + 5, ancre: 'end', note: ecart - d * 2.5 - (dessus ? 12 : 40) });
          essais.push({ x: X(i) + d, y: Y(v[i]) + 5, ancre: 'start', note: ecart - d * 2.5 - (dessus ? 40 : 12) });
        }
      }
      return essais.sort((a, b) => b.note - a.note);
    };
    let etiquettes = '';
    const passage = r.comptes.findIndex((c, i) => i > 0 && c >= 0 && r.comptes[i - 1] < 0);
    let anneau = '';
    if (passage > 0) {
      const [a, b] = [r.comptes[passage - 1], r.comptes[passage]];
      const px = X(passage - 1 + -a / (b - a));
      anneau = `<circle cx="${px}" cy="${zero}" r="6.5" class="fin-passage"/>`;
      posees.push({ x: px - 8, y: zero - 8, l: 16, h: 16 });
      const t = `année ${Math.ceil(passage / 2)}`;
      const essais = [-12, -20, -30, -42].flatMap((d) => [
        { x: px - 4, y: zero + d, ancre: 'end' as const }, { x: px, y: zero + d, ancre: 'middle' as const }, { x: px + 10, y: zero + d, ancre: 'start' as const },
      ]);
      essais.push({ x: px + 8, y: zero + 22, ancre: 'start' }, { x: px + 8, y: zero + 34, ancre: 'start' });
      etiquettes += poser(t, 15, essais, 'fin-etiquette fin-etiquette-vert');
    }
    const coins = (h: number, b: number) => [h + 18, b - 8, (h + b) / 2 + 5].flatMap((y) => [
      { x: GOUTTIERE + 8, y, ancre: 'start' as const }, { x: x1 - 6, y, ancre: 'end' as const }, { x: (GOUTTIERE + x1) / 2, y, ancre: 'middle' as const },
    ]);
    if (zero - HAUT > 24) etiquettes += poser('dans le vert', 14, coins(HAUT, zero), 'fin-etiquette fin-etiquette-vert');
    if (bas - zero > 24) etiquettes += poser('dans le rouge', 14, coins(zero, bas).reverse(), 'fin-etiquette fin-etiquette-rouge');
    if (bonne.length) etiquettes += poser('bonne stratégie', 14, surLigne(bonne, r.comptes), 'fin-etiquette fin-etiquette-bonne');
    etiquettes += poser('toi', 16, surLigne(r.comptes, bonne), 'fin-etiquette');

    const annees = [0, 10, 20, 30, 40].map((q) => `<text x="${q === 40 ? x1 + 4 : X(q)}" y="${yAnnees}" text-anchor="${q === 40 ? 'end' : 'middle'}" class="fin-axe">${q ? `${q / 2} ans` : 'départ'}</text>`
      + `<path d="M${X(q)} ${bas}v5" class="fin-graduation"/>`).join('');
    const H = etages ? rail + 6 + etages * (PICTO + 2) : yAnnees + 8;
    zone.innerHTML = `<svg width="${L}" height="${H}" viewBox="0 0 ${L} ${H}" aria-hidden="true" class="${anime ? 'fin-anime' : ''}">
<defs>
<pattern id="fin-hachures" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#F8D3B8"/><path d="M0 0V8" stroke="var(--fin-tuile)" stroke-width="2.4" opacity=".42"/></pattern>
<clipPath id="fin-haut"><rect x="0" y="0" width="${L}" height="${zero}"/></clipPath>
<clipPath id="fin-bas"><rect x="0" y="${zero}" width="${L}" height="${H}"/></clipPath>
</defs>
<rect x="${GOUTTIERE}" y="${HAUT}" width="${x1 - GOUTTIERE}" height="${zero - HAUT}" fill="#CFE2C0"/>
<rect x="${GOUTTIERE}" y="${zero}" width="${x1 - GOUTTIERE}" height="${bas - zero}" fill="url(#fin-hachures)"/>
${grille}
<path d="M${GOUTTIERE - 4} ${zero}H${x1}" class="fin-zero"/><text x="${GOUTTIERE - 8}" y="${zero + 5}" text-anchor="end" class="fin-axe fin-axe-zero">0\u00a0€</text>
<g class="fin-marques">${marques}</g>${annees}
<g class="fin-lignes"><path d="${chemin(bonne)}" class="fin-ligne-fond"/><path d="${chemin(bonne)}" class="fin-ligne-bonne"/>
<path d="${chemin(r.comptes)}" class="fin-ligne-fond fin-ligne-fond-toi"/>
<path d="${chemin(r.comptes)}" class="fin-ligne-toi fin-trait-vert" clip-path="url(#fin-haut)"/><path d="${chemin(r.comptes)}" class="fin-ligne-toi fin-trait-rouge" clip-path="url(#fin-bas)"/></g>
<g class="fin-marques">${points}${anneau}${etiquettes}</g><g class="fin-curseur"></g></svg>`;
    curseur = zone.querySelector('.fin-curseur');
    montrer(choisi);
  }

  const lire = (e: PointerEvent): void => {
    const x = e.clientX - zone.getBoundingClientRect().left;
    const i = Math.round(((x - X(0)) / (X(NB_POINTS) - X(0))) * NB_POINTS);
    montrer(Math.min(r.comptes.length - 1, Math.max(0, i)));
  };
  zone.addEventListener('pointerdown', (e) => { zone.setPointerCapture(e.pointerId); lire(e); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) lire(e); });
  zone.addEventListener('keydown', (e) => {
    const fin = r.comptes.length - 1;
    const i = choisi ?? fin;
    const vers: Record<string, number> = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, PageDown: i - 10, PageUp: i + 10, Home: 0, End: fin };
    if (!(e.key in vers)) return;
    e.preventDefault();
    montrer(Math.min(fin, Math.max(0, vers[e.key])));
  });

  dessiner(true);
  let largeur = zone.clientWidth;
  const suivi = new ResizeObserver(() => {
    if (!zone.isConnected) { suivi.disconnect(); return; }
    if (zone.clientWidth === largeur) return;
    largeur = zone.clientWidth;
    requestAnimationFrame(() => dessiner(false));
  });
  suivi.observe(zone);
}
