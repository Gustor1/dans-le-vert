// Outils communs : dérouler une partie avec une politique, assainir un choix.
import { accepter, choixParDefaut, jouer, nouvellePartie, offres, NB_TOURS } from '../moteur/index';
import type { Achat, Appareil, Bilan, Choix, Creneau, Etat, ModeBatterie } from '../moteur/index';

export type Politique = (etat: Etat) => Choix;
export interface Partie { etat: Etat; comptes: number[]; choix: Choix[]; historique: Bilan[] }

export const APPAREILS: Appareil[] = ['machine', 'ballon', 'voiture'];
export const CRENEAUX: Creneau[] = ['matin', 'midi', 'soir'];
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

export function peutAcheter(etat: Etat, achat: Achat): boolean {
  return offres(etat).some((o) => o.achat === achat && o.possible);
}

/** Option prise sans réfléchir : réparer une panne, sinon la moins chère. Null sans événement. */
export function optionParDefaut(etat: Etat): string | null {
  if (!etat.evenement) return null;
  if (etat.evenement.options.some((o) => o.id === 'panne-reparer')) return 'panne-reparer';
  return [...etat.evenement.options].sort((a, b) => a.cout - b.cout)[0]?.id ?? null;
}

export function reglage(etat: Etat, machine: Creneau, ballon: Creneau, voiture: Creneau, batterie: ModeBatterie): Choix {
  return { appareils: { machine, ballon, voiture }, batterie, achat: null, evenement: optionParDefaut(etat) };
}

/** Rend un choix jouable dans cet état : achat impossible retiré, événement absent ou différent corrigé. */
export function assainir(etat: Etat, choix: Choix): Choix {
  const achat = choix.achat && peutAcheter(etat, choix.achat) ? choix.achat : null;
  const evenement = !etat.evenement ? null
    : etat.evenement.options.some((o) => o.id === choix.evenement) ? choix.evenement
      : optionParDefaut(etat);
  return { ...choix, appareils: accepter(etat, choix.appareils), achat, evenement };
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

export function jouerPartie(graine: number, politique: Politique): Partie {
  return derouler(nouvellePartie(graine), politique);
}

export { choixParDefaut };
