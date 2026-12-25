// Les trois familles du jeu. Personnes inventées ; horaires d'heures creuses calqués sur les exemples publiés par la CRE
// (annexe « Focus sur l'évolution du placement des heures creuses », février 2025).
import { DONNEES } from '../donnees';
import type { Appareil, FoyerId, Heure, Plage, Saison } from './types';

export interface Dormeur extends Plage { qui: string }
export interface MomentEau { qui: string; heure: Heure; /** litres d'eau à 40 °C */ litres: number; bain?: boolean }
export interface Foyer {
  id: FoyerId;
  nom: string;
  /** trois mots pour choisir */
  resume: string;
  /** ce qui rend cette famille différente à jouer */
  defi: string;
  /** qui réagit pour chaque appareil */
  porteParole: Record<Appareil, string>;
  gens: string[];
  heuresCreuses: Record<Saison, readonly Plage[]>;
  /** quand le bruit de la machine réveille quelqu'un */
  sommeil: readonly Dormeur[];
  eau: readonly MomentEau[];
  /** volume du chauffe-eau, litres */
  ballon: number;
  /** la voiture n'est pas là : impossible de la recharger */
  voitureAbsente: readonly Plage[];
  kwhVoitureParAn: number;
  /** kWh par jour pour machine à laver, lave-vaisselle et sèche-linge */
  kwhMachine: number;
  /** reste de la maison (frigo, cuisson, lumière, écrans), kWh par jour, sans chauffage. Estimation à ± 25 %. */
  base: Record<Saison, number>;
  /** répartition de cette base heure par heure, de 0 h à 23 h ; ramenée à 1 */
  profil: Record<Saison, readonly number[]>;
}

/** Courbes de consommation, en pour-cent du jour. Point de départ : profil RES1 d'Enedis publié par la CRE (2025), sans chauffage.
 *  « presents » = mesuré les week-ends ; « dehors » et « nuit » = estimations faites pour le jeu à partir de ce profil. */
const PROFILS = {
  dehors: {
    ete: [3.3, 2.9, 2.8, 2.7, 2.8, 3, 3.8, 5, 4.8, 3.9, 3.3, 3.5, 4.1, 3.9, 3.8, 3.6, 3.8, 4.4, 5.6, 6.8, 6.6, 6, 5.3, 4.3],
    hiver: [3.1, 2.8, 2.8, 2.9, 3, 3.4, 4.7, 6.2, 5.6, 4.3, 3.3, 3.2, 3.3, 3, 2.9, 2.9, 3.3, 4.3, 6, 7.2, 6.6, 5.9, 5.1, 4.2],
  },
  presents: {
    ete: [3.4, 2.9, 2.7, 2.6, 2.5, 2.5, 2.7, 3.1, 3.8, 4.4, 4.9, 5.4, 5.9, 5.3, 4.9, 4.6, 4.5, 4.5, 4.9, 5.5, 5.4, 5.1, 4.6, 3.9],
    hiver: [3.4, 3.1, 2.8, 2.7, 2.7, 2.7, 2.9, 3.3, 3.9, 4.5, 4.9, 5.4, 5.7, 5.1, 4.7, 4.4, 4.3, 4.7, 5.2, 5.5, 5.3, 4.8, 4.3, 3.7],
  },
  nuit: {
    ete: [3.3, 2.9, 2.8, 2.7, 2.8, 3, 3.8, 3.8, 5.4, 4.5, 3.3, 3.5, 4.1, 3.9, 4.1, 4.5, 5.1, 5.4, 6, 6.2, 5.4, 5, 4.6, 3.9],
    hiver: [3.1, 2.8, 2.8, 2.9, 3, 3.4, 4.7, 5, 6.2, 4.9, 3.3, 3.2, 3.3, 3, 3.2, 3.8, 4.6, 5.3, 6.4, 6.6, 5.4, 4.9, 4.4, 3.8],
  },
} as const;

const lessive = DONNEES.machine.valeur / 365;

export const FOYERS: Record<FoyerId, Foyer> = {
  martin: {
    id: 'martin', nom: 'Nora, Paul et Lili', resume: 'Travail et école la journée',
    defi: 'La maison est vide à midi, quand le soleil est là.',
    gens: ['Lili', 'Paul', 'Nora'],
    porteParole: { machine: 'Lili', ballon: 'Paul', voiture: 'Nora' },
    heuresCreuses: { ete: [{ debut: 1, fin: 6 }, { debut: 12.5, fin: 15.5 }], hiver: [{ debut: 22, fin: 6 }] },
    sommeil: [{ qui: 'Lili', debut: 20.5, fin: 7 }, { qui: 'Paul', debut: 22.5, fin: 6.5 }],
    eau: [
      { qui: 'Paul', heure: 6.5, litres: 45 }, { qui: 'Nora', heure: 7, litres: 45 },
      { qui: 'Lili', heure: 19.5, litres: 70, bain: true },
    ],
    ballon: 150,
    voitureAbsente: [{ debut: 8, fin: 18 }],
    kwhVoitureParAn: DONNEES.voiture.valeur, kwhMachine: lessive,
    base: { ete: 5.9, hiver: 6.5 },
    profil: PROFILS.dehors,
  },
  weber: {
    id: 'weber', nom: 'Josette et Marcel', resume: 'Retraités, à la maison toute la journée',
    defi: 'Leurs heures creuses sont toutes la nuit, et Marcel fait la sieste.',
    gens: ['Josette', 'Marcel'],
    porteParole: { machine: 'Marcel', ballon: 'Josette', voiture: 'Marcel' },
    heuresCreuses: { ete: [{ debut: 23, fin: 7 }], hiver: [{ debut: 23, fin: 7 }] },
    sommeil: [{ qui: 'Josette', debut: 22.5, fin: 7 }, { qui: 'Marcel', debut: 13, fin: 14.5 }],
    eau: [{ qui: 'Josette', heure: 8.5, litres: 45 }, { qui: 'Marcel', heure: 18.5, litres: 45 }],
    ballon: 100,
    voitureAbsente: [{ debut: 9.5, fin: 11.5 }],
    kwhVoitureParAn: DONNEES.voiture.valeur * 0.5, kwhMachine: lessive * 0.7,
    base: { ete: 5.3, hiver: 5.8 },
    profil: PROFILS.presents,
  },
  diallo: {
    id: 'diallo', nom: 'Awa, Moussa et Inès', resume: 'Une infirmière de nuit et deux ados',
    defi: 'Awa dort le jour, et les ados vident le ballon.',
    gens: ['Awa', 'Moussa', 'Inès'],
    porteParole: { machine: 'Awa', ballon: 'Inès', voiture: 'Awa' },
    heuresCreuses: { ete: [{ debut: 1.5, fin: 7 }, { debut: 14, fin: 16.5 }], hiver: [{ debut: 1.5, fin: 7 }, { debut: 14, fin: 16.5 }] },
    sommeil: [{ qui: 'Awa', debut: 9, fin: 15 }, { qui: 'Inès', debut: 22, fin: 6.5 }],
    eau: [
      { qui: 'Inès', heure: 7, litres: 60 }, { qui: 'Awa', heure: 8.5, litres: 45 }, { qui: 'Moussa', heure: 21, litres: 65 },
    ],
    ballon: 150,
    voitureAbsente: [{ debut: 20, fin: 8.5 }],
    kwhVoitureParAn: DONNEES.voiture.valeur, kwhMachine: lessive * 1.2,
    base: { ete: 6.3, hiver: 7 },
    profil: PROFILS.nuit,
  },
};
export const LISTE_FOYERS: readonly Foyer[] = [FOYERS.martin, FOYERS.weber, FOYERS.diallo];
