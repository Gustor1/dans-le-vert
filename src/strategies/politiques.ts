// Les stratégies comparées par `npm run simuler`. Chaque fabrique reçoit la graine et rend une politique neuve.
import type { Achat, Choix, Etat } from '../moteur/index';
import {
  ACHATS, foyerDe, JOURS, SOLEIL, appareilDuFoyer, confort, dansPlages, empechement, productionDuJour, saisonDuTour,
} from '../moteur/index';
import { APPAREILS, HEURES, MODES, choixParDefaut, hasard, optionParDefaut, peutAcheter } from './partie';
import type { Politique } from './partie';

export interface Strategie { id: string; nom: string; evidente: boolean; creer: (graine: number) => Politique }

const SOLEIL_PREVU = { soleil: 1.15, nuages: 1, gris: 0.7 } as const;
/** Ce que vaut un point de moral pour quelqu'un qui tient à sa famille, en € sur la saison. */
const EGARD = 2;

/**
 * Ce que ferait un joueur qui a compris le jeu : il regarde le soleil prévu, ses heures creuses et sa famille,
 * appareil après appareil, à l'heure pleine, sans rejouer la journée ni compter la batterie.
 * Toutes les stratégies qui achètent l'utilisent, sauf le hasard : seule la façon d'acheter les distingue.
 * « Ne rien acheter » garde les réglages par défaut du jeu.
 */
export function reglageAttentif(etat: Etat): Choix {
  const saison = saisonDuTour(etat.tour);
  const f = foyerDe(etat.foyer);
  const defaut = choixParDefaut(etat);
  const appareils = { ...defaut.appareils };
  const total = productionDuJour(saison, etat.puissance, SOLEIL_PREVU[etat.prevision.meteo]);
  const profil = f.profil[saison];
  const somme = profil.reduce((a, b) => a + b, 0);
  const libre = SOLEIL[saison].map((part, i) => Math.max(0, part * total - (f.base[saison] * profil[i >> 1]!) / somme / 2));
  for (const a of ['voiture', 'ballon', 'machine'] as const) {
    if (a === 'voiture' && !etat.voiture) continue;
    const { kwh, duree } = appareilDuFoyer(f, a, saison);
    const n = Math.round(duree * 2), part = kwh / n;
    let mieux = Infinity;
    for (let h = 0; h < 24; h++) {
      if (empechement(etat, a, saison, h)) continue;
      let euros = 0;
      for (let k = 0; k < n; k++) {
        const i = (h * 2 + k) % 48;
        euros += (part - 0.8 * Math.min(part, libre[i]!)) * (dansPlages(i / 2, f.heuresCreuses[saison]) ? etat.prixCreux : etat.prixPlein);
      }
      const prix = euros * JOURS[saison] - EGARD * confort(etat.foyer, a, saison, h);
      if (prix < mieux - 1e-9) { mieux = prix; appareils[a] = h; }
    }
    for (let k = 0; k < n; k++) {
      const i = (appareils[a] * 2 + k) % 48;
      libre[i] = Math.max(0, libre[i]! - part);
    }
  }
  return { ...defaut, appareils, batterie: 'garder', evenement: optionParDefaut(etat) };
}

export function acheterSiPossible(etat: Etat, ...ordre: Achat[]): Achat | null {
  return ordre.find((a) => peutAcheter(etat, a)) ?? null;
}

const un = (a: Achat | null): Achat[] => (a ? [a] : []);
const combien = (e: Etat, a: Achat): number => e.historique.reduce((n, b) => n + b.choix.achats.filter((x) => x === a).length, 0);
const nbPanneauxAchetes = (e: Etat): number => combien(e, 'panneau');

/** Panneaux seuls, au plus `max` achats, puis batteries sans limite si `batteries`. */
export function panneauxPuisBatteries(max: number, batteries: boolean): Politique {
  return (e) => ({
    ...reglageAttentif(e),
    achats: un(nbPanneauxAchetes(e) < max ? acheterSiPossible(e, 'panneau') : batteries ? acheterSiPossible(e, 'batterie') : null),
  });
}

export function politiqueAuHasard(graine: number): Politique {
  const alea = hasard(graine * 7919 + 13);
  const parmi = <T>(l: readonly T[]): T => l[Math.floor(alea() * l.length)] as T;
  return (e) => {
    const c = choixParDefaut(e);
    for (const a of APPAREILS) c.appareils = { ...c.appareils, [a]: parmi(HEURES) };
    const achat = alea() < 0.7 ? null : parmi(ACHATS);
    return {
      ...c,
      batterie: parmi(MODES),
      achats: un(achat && peutAcheter(e, achat) ? achat : null),
      evenement: e.evenement ? parmi(e.evenement.options).id : null,
    };
  };
}

export const STRATEGIES: Strategie[] = [
  { id: 'kit', nom: 'Bons horaires et petit kit', evidente: false, creer: () => (e) => ({ ...reglageAttentif(e), achats: un(acheterSiPossible(e, 'kit')) }) },
  { id: 'horaires', nom: 'Bons horaires, sans achat', evidente: false, creer: () => reglageAttentif },
  { id: 'rien', nom: 'Ne rien acheter', evidente: true, creer: () => choixParDefaut },
  {
    id: 'tout', nom: 'Tout acheter au plus vite', evidente: true,
    creer: () => (e) => {
      // Tourne entre les achats pour vraiment tout prendre. Remplacer du matériel qui marche encore n'en fait pas partie.
      const ordre: Achat[] = e.tour % 2 === 0 ? ['panneau', 'batterie', 'thermo', 'pilotage', 'kit'] : ['batterie', 'panneau', 'thermo', 'pilotage', 'kit'];
      return { ...reglageAttentif(e), achats: un(acheterSiPossible(e, ...ordre)) };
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
        return { ...reglageAttentif(e), achats: un(achat) };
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
      // Le petit kit d'abord, puis des panneaux, sans excès ; il arrête d'investir quand il reste trop peu d'années.
      achats: un(e.tour > 14 ? null : e.panneaux < 2 ? acheterSiPossible(e, 'kit') : nbPanneauxAchetes(e) < (e.voiture ? 2 : 1) ? acheterSiPossible(e, 'panneau') : null),
    }),
  },
];
