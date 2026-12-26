// Le chauffe-eau : un ballon qui se vide douche après douche et se remplit de chaleur pendant la chauffe.
// Le niveau se compte en litres d'eau à 40 °C, celle qui sort de la douche.
import { DONNEES } from '../donnees';
import { modulo, NB_PAS, pasDeLHeure } from './horloge';
import { foyerDe, type Foyer } from './foyers';
import type { Douche, FoyerId, Heure, Saison } from './types';

/** Eau froide du réseau, °C. */
export const EAU_FROIDE: Record<Saison, number> = { ete: 16, hiver: 9 };
const CHAUDE = 55;
const DOUCHE = 40;
/** L'eau froide qui entre par le bas se mélange : tout le ballon n'est pas utilisable. */
const PART_UTILE = 0.75;
/** Le ballon perd un peu de chaleur, heure après heure. */
const PERTE_PAR_HEURE = 0.008;
const KWH_PAR_LITRE_DEGRE = 1.163e-3;

/** Litres à 40 °C que donne un ballon plein. */
export const reserve = (f: Foyer, s: Saison): number => (f.ballon * PART_UTILE * (CHAUDE - EAU_FROIDE[s])) / (DOUCHE - EAU_FROIDE[s]);
const kwhParLitre = (s: Saison): number => KWH_PAR_LITRE_DEGRE * (DOUCHE - EAU_FROIDE[s]);

/** kWh de chaleur par jour : l'eau tirée, plus la chaleur perdue par le ballon. */
function chaleur(f: Foyer, s: Saison): number {
  return f.eau.reduce((n, e) => n + e.litres, 0) * kwhParLitre(s) + reserve(f, s) * kwhParLitre(s) * PERTE_PAR_HEURE * 24;
}
/** kWh de courant par jour. */
export const kwhBallon = (f: Foyer, s: Saison): number => chaleur(f, s) / f.cop;
export const dureeBallon = (f: Foyer, s: Saison): number => Math.max(1, Math.ceil((2 * chaleur(f, s)) / DONNEES.puissanceBallon.valeur)) / 2;

export const CHAUD = 0.9;
export const TIEDE = 0.5;

function calculer(f: Foyer, s: Saison, depart: Heure): Douche[] {
  const plein = reserve(f, s);
  const parPas = DONNEES.puissanceBallon.valeur / 2 / kwhParLitre(s);
  const debut = pasDeLHeure(depart);
  let niveau = plein;
  let douches: Douche[] = [];
  // Trois jours de suite : le ballon retrouve toujours le même rythme.
  for (let jour = 0; jour < 3; jour++) {
    douches = [];
    let chauffe = true;
    for (let k = 0; k < NB_PAS; k++) {
      const pas = modulo(debut + k);
      niveau *= 1 - PERTE_PAR_HEURE / 2;
      if (chauffe) {
        niveau += parPas;
        if (niveau >= plein) { niveau = plein; chauffe = false; }
      }
      for (const e of f.eau) {
        if (pasDeLHeure(e.heure) !== pas) continue;
        const part = Math.min(1, niveau / e.litres);
        niveau = Math.max(0, niveau - e.litres);
        douches.push({ qui: e.qui, heure: e.heure, bain: e.bain ?? false, eau: part >= CHAUD ? 'chaude' : part >= TIEDE ? 'tiede' : 'froide' });
      }
    }
  }
  return douches.sort((a, b) => a.heure - b.heure);
}

const memoire = new Map<string, Douche[]>();
/** Les douches d'une journée type, selon l'heure où le ballon se met à chauffer. */
export function douchesDuJour(foyer: FoyerId, s: Saison, depart: Heure): Douche[] {
  const cle = `${foyer}${s}${depart}`;
  let d = memoire.get(cle);
  if (!d) memoire.set(cle, d = calculer(foyerDe(foyer), s, depart));
  return d;
}
