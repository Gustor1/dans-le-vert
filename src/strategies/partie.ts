// Outils communs : dérouler une partie avec une politique, assainir un choix.
import { accepter, choixParDefaut, jouer, nouvellePartie, offres, preparer, NB_TOURS, TOUR_INVESTIR } from '../moteur/index';
import type { Achat, Appareil, Bilan, Choix, Etat, FoyerId, Heure, ModeBatterie } from '../moteur/index';

export type Politique = (etat: Etat) => Choix;
export interface Partie { etat: Etat; comptes: number[]; choix: Choix[]; historique: Bilan[] }

export const APPAREILS: Appareil[] = ['machine', 'ballon', 'voiture'];
export const HEURES: readonly Heure[] = Array.from({ length: 48 }, (_, i) => i / 2);
export const MODES: ModeBatterie[] = ['garder', 'vendre'];

/** Générateur pseudo-aléatoire (mulberry32), indépendant de celui du moteur. */
export function hasard(graine: number): () => number {
  let a = (graine ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Comme le joueur : on peut acheter à tout moment, à partir de TOUR_INVESTIR. */
export function peutAcheter(etat: Etat, achat: Achat): boolean {
  return etat.tour >= TOUR_INVESTIR && offres(etat).some((o) => o.achat === achat && o.possible);
}

/** Ce que répond quelqu'un de sensé : réparer, éviter le gaspillage bon marché. */
const BON_SENS: readonly string[] = [
  'panne-reparer', 'grele-assurance', 'tele-midi', 'bebe-corde', 'piscine-non', 'ado-pommeau', 'claire-pommeau', 'douches-pommeau', 'atelier-jour', 'jeux-jour',
  'froid-plaid', 'binta-plaid', 'petits-picnic', 'linge-Lili', 'linge-Moussa', 'clim-volets', 'velo-trajets',
];
/** L'option de bon sens, sinon la moins chère. Null sans événement. */
export function optionParDefaut(etat: Etat): string | null {
  if (!etat.evenement) return null;
  const sage = etat.evenement.options.find((o) => BON_SENS.includes(o.id) && !o.refus);
  if (sage) return sage.id;
  return etat.evenement.options.filter((o) => !o.refus).sort((a, b) => a.cout - b.cout)[0]?.id ?? null;
}

/** Rend un choix jouable dans cet état : achat impossible retiré, événement absent ou différent corrigé. */
export function assainir(etat: Etat, choix: Choix): Choix {
  const evenement = !etat.evenement ? null
    : etat.evenement.options.some((o) => o.id === choix.evenement && !o.refus) ? choix.evenement
      : optionParDefaut(etat);
  const achats: Achat[] = [];
  if (choix.achats.length && etat.tour >= TOUR_INVESTIR) {
    let e = preparer(etat, { achats: [], evenement }).etat;
    for (const a of choix.achats) {
      if (!peutAcheter(e, a)) continue;
      achats.push(a);
      e = preparer(e, { achats: [a], evenement: null }).etat;
    }
  }
  return { ...choix, appareils: accepter(etat, choix.appareils), achats, evenement };
}

export function derouler(depart: Etat, politique: Politique): Partie {
  let etat = depart;
  const comptes = [etat.compte];
  const choix: Choix[] = [];
  const historique: Bilan[] = [];
  while (etat.tour < NB_TOURS) {
    const c = assainir(etat, politique(etat));
    const r = jouer(etat, c, { phrase: false });
    choix.push(c);
    historique.push(r.bilan);
    comptes.push(r.etat.compte);
    etat = r.etat;
  }
  return { etat, comptes, choix, historique };
}

export function jouerPartie(graine: number, politique: Politique, foyer: FoyerId = 'martin'): Partie {
  return derouler(nouvellePartie(graine, foyer), politique);
}

export { choixParDefaut };
