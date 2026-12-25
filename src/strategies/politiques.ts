// Les stratégies comparées par `npm run simuler`. Chaque fabrique reçoit la graine et rend une politique neuve.
import type { Achat, Choix, Etat } from '../moteur/index';
import { saisonDuTour } from '../moteur/index';
import { APPAREILS, CRENEAUX, MODES, choixParDefaut, hasard, peutAcheter, reglage } from './partie';
import type { Politique } from './partie';

export interface Strategie { id: string; nom: string; evidente: boolean; creer: (graine: number) => Politique }

/**
 * Regarde la saison et la prévision, sans calcul : ce que ferait un joueur qui a compris le jeu.
 * Toutes les stratégies qui achètent l'utilisent, sauf le hasard : seule la façon d'acheter les distingue.
 * « Ne rien acheter » garde les réglages par défaut du jeu.
 */
export function reglageAttentif(etat: Etat): Choix {
  const saison = saisonDuTour(etat.tour) === 'ete' ? 1 : 0.5;
  const temps = { soleil: 1.2, nuages: 1, gris: 0.65 }[etat.prevision.meteo];
  // Ce que le soleil de midi peut faire tourner, en gros, avant les heures creuses.
  const soleil = etat.puissance * saison * temps;
  const midiSi = (seuil: number) => (soleil >= seuil ? 'midi' : 'soir');
  // La machine jamais la nuit : elle réveille la famille. La voiture à midi seulement si le moral suit.
  return reglage(etat, 'midi', midiSi(1.2), etat.moral >= 55 ? midiSi(3) : 'soir', 'garder');
}

export function acheterSiPossible(etat: Etat, ...ordre: Achat[]): Achat | null {
  return ordre.find((a) => peutAcheter(etat, a)) ?? null;
}

const nbPanneauxAchetes = (e: Etat): number => Math.round((e.panneaux - 1) / 2);

/** Panneaux seuls, au plus `max` achats, puis batteries sans limite si `batteries`. */
export function panneauxPuisBatteries(max: number, batteries: boolean): Politique {
  return (e) => ({
    ...reglageAttentif(e),
    achat: nbPanneauxAchetes(e) < max ? acheterSiPossible(e, 'panneau') : batteries ? acheterSiPossible(e, 'batterie') : null,
  });
}

export function politiqueAuHasard(graine: number): Politique {
  const alea = hasard(graine * 7919 + 13);
  const parmi = <T>(l: readonly T[]): T => l[Math.floor(alea() * l.length)] as T;
  return (e) => {
    const c = choixParDefaut(e);
    for (const a of APPAREILS) c.appareils = { ...c.appareils, [a]: parmi(CRENEAUX) };
    const achats: (Achat | null)[] = [null, 'panneau', 'batterie', 'pilotage'];
    const achat = parmi(achats);
    return {
      ...c,
      batterie: parmi(MODES),
      achat: achat && peutAcheter(e, achat) ? achat : null,
      evenement: e.evenement ? parmi(e.evenement.options).id : null,
    };
  };
}

export const STRATEGIES: Strategie[] = [
  { id: 'rien', nom: 'Ne rien acheter', evidente: true, creer: () => choixParDefaut },
  {
    id: 'tout', nom: 'Tout acheter au plus vite', evidente: true,
    creer: () => (e) => {
      // Tourne entre les trois achats pour vraiment tout prendre.
      const ordre: Achat[] = e.tour % 2 === 0 ? ['pilotage', 'panneau', 'batterie'] : ['pilotage', 'batterie', 'panneau'];
      return { ...reglageAttentif(e), achat: acheterSiPossible(e, ...ordre) };
    },
  },
  {
    id: 'peu-a-peu', nom: 'Acheter peu à peu', evidente: true,
    creer: () => {
      const suite: Achat[] = ['panneau', 'batterie', 'pilotage', 'panneau', 'batterie'];
      let rang = 0;
      return (e) => {
        let achat: Achat | null = null;
        const voulu = suite[rang];
        if (voulu && e.tour >= rang * 6 && peutAcheter(e, voulu)) { achat = voulu; rang++; }
        return { ...reglageAttentif(e), achat };
      };
    },
  },
  { id: 'enorme-batterie', nom: 'Énorme batterie', evidente: true, creer: () => panneauxPuisBatteries(1, true) },
  { id: 'panneaux', nom: 'Seulement des panneaux', evidente: true, creer: () => panneauxPuisBatteries(99, false) },
  { id: 'hasard', nom: 'Jouer au hasard', evidente: false, creer: politiqueAuHasard },
  {
    id: 'attentif', nom: 'Joueur attentif', evidente: false,
    creer: () => (e) => ({
      ...reglageAttentif(e),
      // Des panneaux tôt, sans excès ; il arrête d'investir quand il reste trop peu d'années.
      achat: e.tour <= 14 && nbPanneauxAchetes(e) < (e.voiture ? 3 : 2) ? acheterSiPossible(e, 'panneau') : null,
    }),
  },
];
