// La famille : un moral de 0 à 100, que les heures des appareils font monter ou descendre.
// Les points de moral sont une hypothèse de JEU, sans source : à citer dans « Comment c'est calculé ».
// L'eau chaude, elle, suit une vraie logique de ballon : voir eau.ts.
import { douchesDuJour } from './eau';
import { foyerDe } from './foyers';
import { dansPlage, modulo, pasDeLHeure, recouvrement } from './horloge';
import { DUREE_MACHINE, DUREE_VOITURE } from './hypotheses';
import type { Appareil, Etat, FoyerId, Heure, Plage, Saison } from './types';

export const MORAL_DEPART = 70;
/** Sans rien de particulier, le moral revient vers cette valeur : on se remet d'une mauvaise saison. */
const MORAL_REPOS = 60;
const RETOUR = 0.15;
/** Être réveillé juste avant le réveil gêne moins qu'en pleine nuit : part de la gêne selon les heures qui restaient à dormir. */
const FIN_DE_NUIT = [{ reste: 1, part: 0.25 }, { reste: 2, part: 0.5 }] as const;
/** Points de moral par heure de sommeil gâchée par la machine, avec un maximum. */
const BRUIT_PAR_HEURE = -6;
const BRUIT_MAX = -12;
const MACHINE_TRANQUILLE = 2;
const EAU = { chaude: 1, tiede: -4, froide: -10 } as const;
/** À partir de là, le réglage gâche vraiment la vie : une famille à bout le refuse, le pilotage l'évite. */
const PENIBLE = -6;
export const CONFORT_EVENEMENT: Record<string, number> = {
  'canicule-clim': 4, 'canicule-ventilateur': -3, 'gris-film': 4, 'gris-rien': -5, 'prix-veilles': -2, 'panne-attendre': -3,
  'sale-perche': -1, 'demarcheur-signer': -6,
  'tele-midi': -1, 'tele-soir': 1, 'bebe-seche': 4, 'bebe-corde': 0, 'piscine-non': -3, 'piscine-oui': 10, 'ado-rien': 2, 'ado-pommeau': -1,
  'linge-Lili': -2, 'sac-Lili': 3, 'petits-picnic': 2, 'petits-gateaux': 5, 'atelier-soir': 4, 'atelier-jour': 0, 'froid-plaid': 0, 'froid-radiateur': 4,
  'claire-rien': 2, 'claire-pommeau': 0, 'claire-salut': 1, 'jeux-soir': 4, 'jeux-jour': -2, 'jour-ok': 6, 'binta-plaid': 0, 'binta-radiateur': 4,
  'douches-rien': 2, 'douches-pommeau': 0, 'linge-Moussa': -2, 'sac-Moussa': 3, 'frigo-garage': 2,
  'clim-volets': -2, 'clim-oui': 6, 'velo-dimanche': 2, 'velo-trajets': 1,
};
export const CONFORT_VERT = 10;

export type Humeur = 'forme' | 'bien' | 'fatigue' | 'bout';
export const SEUILS = { forme: 75, bien: 45, fatigue: 25 } as const;
export const humeur = (moral: number): Humeur =>
  moral >= SEUILS.forme ? 'forme' : moral >= SEUILS.bien ? 'bien' : moral >= SEUILS.fatigue ? 'fatigue' : 'bout';
/** Une famille en forme fait attention ; une famille fatiguée compense : écrans, plats au four, petit chauffage. */
export const CONSO_SOIR: Record<Humeur, number> = { forme: 0.95, bien: 1, fatigue: 1.15, bout: 1.35 };
export const facteurFamille = (moral: number): number => CONSO_SOIR[humeur(moral)];

export interface Bruit { qui: string; heures: number; /** heures gâchées, allégées en fin de nuit */ gene: number; /** réveil dans les 2 dernières heures de la nuit */ fin: boolean }
const longueur = (p: Plage): number => (p.fin - p.debut + 24) % 24;
/** Une sieste est courte : tout y compte pareil. */
const estSieste = (p: Plage): boolean => longueur(p) < 4;
/** Ce que pèse le bruit pendant cette demi-heure de sommeil : 1 en pleine nuit, moins juste avant le réveil. */
export function poidsSommeil(p: Plage, h: Heure): number {
  if (!dansPlage(h, p)) return 0;
  const reste = (p.fin - h + 24) % 24;
  return estSieste(p) ? 1 : FIN_DE_NUIT.find((f) => reste <= f.reste)?.part ?? 1;
}
/** Qui la machine réveille, et combien d'heures. */
export function bruit(foyer: FoyerId, h: Heure): Bruit[] {
  return foyerDe(foyer).sommeil.map((d) => {
    let gene = 0;
    for (let i = 0; i < DUREE_MACHINE * 2; i++) gene += poidsSommeil(d, modulo(pasDeLHeure(h) + i) / 2) / 2;
    return { qui: d.qui, heures: recouvrement(h, DUREE_MACHINE, [d]), gene, fin: !estSieste(d) && dansPlage(h, d) && poidsSommeil(d, h) < 1 };
  }).filter((b) => b.heures > 0);
}

/** Points de moral dus à un appareil lancé à cette heure. */
export function confort(foyer: FoyerId, a: Appareil, saison: Saison, h: Heure): number {
  if (a === 'machine') {
    const gene = Math.max(0, ...bruit(foyer, h).map((b) => b.gene));
    return gene > 0 ? Math.max(BRUIT_MAX, gene * BRUIT_PAR_HEURE) : MACHINE_TRANQUILLE;
  }
  if (a === 'ballon') return douchesDuJour(foyer, saison, h).reduce((s, d) => s + EAU[d.eau], 0);
  return 1;
}
export const penible = (foyer: FoyerId, a: Appareil, saison: Saison, h: Heure): boolean => confort(foyer, a, saison, h) <= PENIBLE;

/** La voiture ne peut charger que quand elle est là, pendant toute la recharge. */
export const voitureLa = (foyer: FoyerId, h: Heure): boolean => recouvrement(h, DUREE_VOITURE, foyerDe(foyer).voitureAbsente) === 0;

const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];
export function confortAppareils(foyer: FoyerId, heures: Record<Appareil, Heure>, saison: Saison, voiture: boolean): number {
  return APPAREILS.reduce((s, a) => s + (a === 'voiture' && !voiture ? 0 : confort(foyer, a, saison, heures[a])), 0);
}
export function moralSuivant(moral: number, effet: number): number {
  return Math.min(100, Math.max(0, moral + (MORAL_REPOS - moral) * RETOUR + effet));
}

/** Pourquoi cette heure n'est pas jouable, ou null. */
export function empechement(etat: Pick<Etat, 'moral' | 'foyer'>, a: Appareil, saison: Saison, h: Heure): 'absente' | 'refus' | null {
  if (a === 'voiture') return voitureLa(etat.foyer, h) ? null : 'absente';
  return humeur(etat.moral) === 'bout' && penible(etat.foyer, a, saison, h) ? 'refus' : null;
}
/** Remplace une heure impossible par l'heure permise la plus proche. */
export function accepter(etat: Pick<Etat, 'moral' | 'tour' | 'foyer'>, heures: Record<Appareil, Heure>): Record<Appareil, Heure> {
  const saison: Saison = etat.tour % 2 === 0 ? 'ete' : 'hiver';
  const r = { ...heures };
  for (const a of APPAREILS) {
    for (let k = 0; k <= 24 && empechement(etat, a, saison, r[a]); k++) {
      const apres = (heures[a] + k / 2) % 24, avant = (heures[a] - k / 2 + 24) % 24;
      r[a] = !empechement(etat, a, saison, apres) ? apres : avant;
    }
  }
  return r;
}
