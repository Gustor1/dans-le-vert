// L'affiche du résultat : le compte sur 20 ans devient le paysage, la ligne zéro est le sol.
import type { Etat } from '../moteur/types';
import { lireResultat, type Resultat } from './texte';

const L = 1080;
const H = 1350;
const CADRE = 40;
const C = {
  creme: '#FFF4DC', papier: '#F7E3B8', encre: '#2A2A3C', soleil: '#F4B32C', tuile: '#D2502B',
  sapin: '#1E6F4C', ciel: '#9CCFD0', nuit: '#26355C', rose: '#F0A58A',
};
const TITRE = '"Grandstander Variable", Grandstander, "Trebuchet MS", sans-serif';
const TEXTE = '"Atkinson Hyperlegible", Verdana, sans-serif';
const TOURS = 40;
/** Zone du paysage : elle descend jusqu'au bandeau du bas. */
const HAUT_COURBE = 640;
const BAS = 1190;

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];

async function chargerPolices(): Promise<void> {
  if (!document.fonts) return;
  const polices = Promise.all([
    document.fonts.load(`800 100px ${TITRE}`, 'Dans le vert 0123456789+−€'),
    document.fonts.load(`700 40px ${TEXTE}`, 'année'),
  ]).then(() => document.fonts.ready);
  // Une police qui n'arrive pas ne doit pas empêcher de partager.
  await Promise.race([polices.catch(() => undefined), new Promise((ok) => { setTimeout(ok, 2500); })]);
}

export async function dessinerAffiche(etat: Etat, adresse: string): Promise<Blob> {
  await chargerPolices();
  const toile = document.createElement('canvas');
  toile.width = L;
  toile.height = H;
  const c = toile.getContext('2d');
  if (!c) throw new Error('Canvas indisponible');
  const r = lireResultat(etat);

  c.fillStyle = C.creme;
  c.fillRect(0, 0, L, H);
  c.save();
  c.beginPath();
  c.rect(CADRE, CADRE, L - 2 * CADRE, BAS - CADRE);
  c.clip();
  const comptes = [etat.historique[0]?.compteAvant ?? etat.compte, ...etat.historique.map((b) => b.compteApres)];
  const { sol, y } = echelle(comptes);
  fond(c, sol);
  paysage(c, comptes, sol, y, etat);
  c.restore();

  titre(c, r);
  compteur(c, r);
  bandeau(c, adresse);
  grain(c);

  const image = await new Promise<Blob | null>((ok) => { toile.toBlob(ok, 'image/png'); });
  toile.width = 0; // libère tout de suite la mémoire, comptée sur iOS
  if (!image) throw new Error('Image impossible');
  return image;
}

/** Même échelle au-dessus et au-dessous de zéro, avec toujours de la place pour la maison. */
function echelle(comptes: number[]): { sol: number; y: (euros: number) => number } {
  const plusHaut = Math.max(0, ...comptes);
  const plusBas = Math.max(0, ...comptes.map((v) => -v));
  const hauteur = BAS - 50 - HAUT_COURBE;
  const part = Math.min(0.72, Math.max(0.6, plusHaut / (plusHaut + plusBas || 1)));
  const sol = HAUT_COURBE + hauteur * part;
  const k = Math.min((sol - HAUT_COURBE) / (plusHaut || 1), (hauteur * (1 - part)) / (plusBas || 1));
  return { sol, y: (euros) => sol - euros * k };
}

function forme(c: Ctx, couleur: string, points: Point[]): void {
  c.fillStyle = couleur;
  c.beginPath();
  points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.closePath();
  c.fill();
}

function fond(c: Ctx, sol: number): void {
  c.fillStyle = C.ciel;
  c.fillRect(0, 0, L, H);
  // Soleil aux rayons découpés, derrière le compteur.
  c.save();
  c.translate(L - 190, 235);
  c.fillStyle = C.papier;
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8);
    forme(c, C.papier, [[-20, -150], [20, -150], [135, -1500], [-135, -1500]]);
  }
  c.fillStyle = C.soleil;
  c.beginPath();
  c.arc(0, 0, 122, 0, 2 * Math.PI);
  c.fill();
  c.restore();
  // Les Vosges : deux lignes de ballons arrondis.
  crete(c, '#7DB3B4', sol - 235, 34, 210, 0.4);
  crete(c, '#5C9793', sol - 130, 26, 165, 2.1);
}

function crete(c: Ctx, couleur: string, y: number, ampleur: number, pas: number, phase: number): void {
  c.fillStyle = couleur;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= L; x += 8) {
    c.lineTo(x, y + ampleur * (Math.sin(x / pas + phase) + 0.45 * Math.sin((x / pas) * 2.3 + phase * 3)));
  }
  c.lineTo(L, H);
  c.fill();
}

function paysage(c: Ctx, comptes: number[], sol: number, y: (e: number) => number, etat: Etat): void {
  const g = CADRE;
  const d = L - CADRE;
  const x = (i: number): number => g + ((d - g) * i) / TOURS;
  maison(c, 78, sol, etat);
  c.fillStyle = C.papier;
  c.fillRect(0, sol, L, H - sol);

  const points: Point[] = comptes.map((v, i) => [x(i), y(v)]);
  const fin = points[points.length - 1]!;
  const aire: Point[] = [[g, sol], ...points, [fin[0], sol]];
  // La même surface est peinte deux fois : en vert au-dessus du sol, en rouge au-dessous.
  for (const [couleur, haut, bas] of [[C.sapin, 0, sol], [C.tuile, sol, H]] as const) {
    c.save();
    c.beginPath();
    c.rect(0, haut, L, bas - haut);
    c.clip();
    forme(c, couleur, aire);
    c.restore();
  }
  c.strokeStyle = C.encre;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.lineWidth = 9;
  c.beginPath();
  points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.stroke();

  // Ligne zéro
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(g, sol);
  c.lineTo(d, sol);
  c.stroke();
  const finRouge = fin[1] > sol;
  etiquette(c, '0 €', d - 20, finRouge ? sol - 26 : sol + 32, 'right');
  etiquette(c, 'an 1', g + 20, BAS - 24, 'left');
  etiquette(c, 'an 20', d - 20, BAS - 24, 'right');

  const passage = etat.historique.findIndex((b) => b.passageAuVert);
  // Tout à gauche, le fanion cacherait la maison ; le compteur donne déjà l'année.
  if (passage >= 0 && etat.anneeVert !== null && x(passage + 1) > 320) drapeau(c, x(passage + 1), sol, `année ${etat.anneeVert}`);
}

/** Petit texte sur une pastille de papier, lisible sur le rouge comme sur le vert. */
function etiquette(c: Ctx, texte: string, x: number, y: number, cote: 'left' | 'right'): void {
  c.font = `700 30px ${TEXTE}`;
  c.textAlign = cote;
  c.textBaseline = 'middle';
  const l = c.measureText(texte).width;
  c.fillStyle = C.papier;
  c.fillRect(cote === 'left' ? x - 10 : x - l - 10, y - 20, l + 20, 40);
  c.fillStyle = C.encre;
  c.fillText(texte, x, y + 2);
}

/** Fanion planté là où le compte sort du rouge. */
function drapeau(c: Ctx, x: number, sol: number, texte: string): void {
  c.font = `800 34px ${TITRE}`;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const l = c.measureText(texte).width + 52;
  const versGauche = x - l > 330; // à gauche de préférence : la colline monte à droite
  const s = versGauche ? -1 : 1;
  const haut = sol - 170;
  c.fillStyle = C.encre;
  c.fillRect(x - 4, haut - 12, 8, 182);
  forme(c, C.creme, [[x, haut], [x + s * l, haut], [x + s * (l - 18), haut + 29], [x + s * l, haut + 58], [x, haut + 58]]);
  c.fillStyle = C.sapin;
  c.fillText(texte, x + s * (l / 2 - 6), haut + 32);
}

/** Maison à colombages, posée sur la ligne zéro. Le toit porte les panneaux achetés. */
function maison(c: Ctx, x: number, sol: number, etat: Etat): void {
  const l = 220;
  const mur = sol - 122;
  const faite = mur - 118;
  // Cheminée, nid et cigogne, décalés vers le centre du toit
  c.save();
  c.translate(-42, -6);
  c.fillStyle = C.rose;
  c.fillRect(x + 166, faite + 6, 30, 70);
  c.fillStyle = C.encre;
  c.fillRect(x + 154, faite - 2, 54, 9);
  c.fillStyle = C.creme;
  c.beginPath();
  c.ellipse(x + 182, faite - 27, 21, 11, -0.25, 0, 2 * Math.PI);
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = C.creme;
  c.beginPath();
  c.moveTo(x + 166, faite - 28);
  c.quadraticCurveTo(x + 150, faite - 40, x + 162, faite - 58);
  c.stroke();
  forme(c, C.tuile, [[x + 160, faite - 63], [x + 160, faite - 55], [x + 134, faite - 52]]);
  forme(c, C.encre, [[x + 188, faite - 33], [x + 214, faite - 20], [x + 184, faite - 18]]);
  c.fillStyle = C.tuile;
  c.fillRect(x + 180, faite - 17, 3, 16);
  c.fillRect(x + 187, faite - 17, 3, 16);
  c.restore();

  // Murs et pans de bois
  c.fillStyle = C.creme;
  c.fillRect(x + 12, mur, l - 24, 122);
  c.strokeStyle = '#6B3F2A';
  c.lineWidth = 9;
  c.lineCap = 'butt';
  const trait = (...p: Point[]): void => {
    c.beginPath();
    p.forEach(([a, b], i) => (i ? c.lineTo(x + a, mur + b) : c.moveTo(x + a, mur + b)));
    c.stroke();
  };
  trait([16, 0], [16, 122]);
  trait([204, 0], [204, 122]);
  trait([12, 58], [208, 58]);
  trait([72, 0], [72, 122]);
  trait([148, 0], [148, 122]);
  trait([18, 118], [70, 60]);
  trait([202, 118], [150, 60]);
  // Porte et fenêtres
  c.fillStyle = C.sapin;
  c.fillRect(x + 88, mur + 64, 44, 58);
  c.fillStyle = C.soleil;
  for (const f of [30, 96, 162]) c.fillRect(x + f, mur + 16, 28, 30);

  // Toit pentu, puis panneaux en rangées inclinées
  const p: Point[] = [[x - 14, mur + 6], [x + 34, faite], [x + l - 34, faite], [x + l + 14, mur + 6]];
  forme(c, C.tuile, p);
  const nombre = Math.max(0, Math.min(15, Math.round(etat.panneaux)));
  const haut = mur + 6 - faite;
  for (let i = 0; i < nombre; i++) {
    const rang = Math.floor(i / 5);
    const col = i % 5;
    const v0 = 0.1 + rang * 0.28;
    const v1 = v0 + 0.24;
    const px = (v: number, u: number): number => x + 34 - 48 * v + 14 + u * (l - 68 + 96 * v - 28);
    const u0 = col / 5 + 0.01;
    const u1 = (col + 1) / 5 - 0.01;
    forme(c, C.nuit, [
      [px(v0, u0), faite + v0 * haut], [px(v0, u1), faite + v0 * haut],
      [px(v1, u1), faite + v1 * haut], [px(v1, u0), faite + v1 * haut],
    ]);
  }
}

function titre(c: Ctx, r: Resultat): void {
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = C.nuit;
  c.font = `900 146px ${TITRE}`;
  c.fillText('Dans le vert', 84, 206);
  c.font = `700 37px ${TEXTE}`;
  c.fillText(`20 ans chez ${r.chez}.`, 90, 268);
}

/** Le vieux compteur : cadre émaillé, un rouleau par chiffre, signe sur le premier. */
function compteur(c: Ctx, r: Resultat): void {
  const x = 84;
  const y = 312;
  const l = L - 2 * x;
  const h = 292;
  const etat = r.vert ? C.sapin : C.tuile;
  c.fillStyle = C.encre;
  c.beginPath();
  c.roundRect(x, y, l, h, 30);
  c.fill();
  c.fillStyle = C.creme;
  c.beginPath();
  c.roundRect(x + 9, y + 9, l - 18, h - 18, 22);
  c.fill();
  c.fillStyle = C.encre;
  for (const [vx, vy] of [[x + 32, y + 32], [x + l - 32, y + 32], [x + 32, y + h - 32], [x + l - 32, y + h - 32]] as const) {
    c.beginPath();
    c.arc(vx, vy, 8, 0, 2 * Math.PI);
    c.fill();
  }

  const signes = [...r.scoreEcrit.replace(/\u00a0/g, '')];
  const pas = Math.min(122, (l - 130) / signes.length);
  const larg = pas - 10;
  let px = L / 2 - (pas * signes.length) / 2 + 5;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const s of signes) {
    const estChiffre = /\d/.test(s);
    if (s !== '€') {
      c.fillStyle = estChiffre ? C.encre : etat;
      c.fillRect(px, y + 38, larg, 138);
      if (estChiffre) {
        c.fillStyle = '#44445A'; // arrondi du rouleau, en aplat
        c.fillRect(px, y + 62, larg, 90);
      }
    }
    c.fillStyle = s === '€' ? C.encre : C.creme;
    c.font = `800 ${Math.min(116, pas)}px ${TITRE}`;
    // Centrage optique : les métriques de la police ne sont pas symétriques.
    const m = c.measureText(s);
    c.fillText(s, px + larg / 2, y + 107 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    px += pas;
  }

  c.fillStyle = etat;
  c.fillRect(x + 62, y + 196, l - 124, 66);
  c.fillStyle = C.creme;
  c.font = `800 46px ${TITRE}`;
  c.fillText(r.mention, L / 2, y + 232);
}

function bandeau(c: Ctx, adresse: string): void {
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillStyle = C.nuit;
  c.font = `900 62px ${TITRE}`;
  c.fillText('Tu fais mieux ?', CADRE + 6, 1276);
  const place = L - CADRE - 6 - (CADRE + 6 + c.measureText('Tu fais mieux ?').width + 36);
  let taille = 36;
  do c.font = `700 ${taille}px ${TEXTE}`; while (c.measureText(adresse).width > place && --taille > 18);
  c.textAlign = 'right';
  c.fillText(adresse, L - CADRE - 6, 1276, place);
}

/** Grain de papier léger, identique d'une image à l'autre. */
function grain(c: Ctx): void {
  let g = 7;
  const alea = (): number => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,244,220,.16)' : 'rgba(42,42,60,.07)';
    c.fillRect(alea() * L, alea() * H, 1 + alea() * 2.5, 1 + alea() * 2.5);
  }
}
