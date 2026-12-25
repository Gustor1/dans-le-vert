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
  /** reste de la maison (frigo, cuisson, lumière, écrans), kWh par jour */
  base: Record<Saison, number>;
  /** répartition de cette base heure par heure, de 0 h à 23 h ; ramenée à 1 */
  profil: readonly number[];
}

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
      { qui: 'Paul', heure: 6.5, litres: 50 }, { qui: 'Nora', heure: 7, litres: 50 },
      { qui: 'Lili', heure: 19.5, litres: 80, bain: true },
    ],
    ballon: 150,
    voitureAbsente: [{ debut: 8, fin: 18 }],
    kwhVoitureParAn: DONNEES.voiture.valeur, kwhMachine: lessive,
    base: { ete: 5.5, hiver: 8.5 },
    profil: [2, 2, 2, 2, 2, 2, 4, 6, 4, 2, 2, 2, 3, 2, 2, 2, 3, 5, 8, 10, 9, 7, 5, 3],
  },
  weber: {
    id: 'weber', nom: 'Josette et Marcel', resume: 'Retraités, à la maison toute la journée',
    defi: 'Leurs heures creuses sont toutes la nuit, et Marcel fait la sieste.',
    gens: ['Josette', 'Marcel'],
    porteParole: { machine: 'Marcel', ballon: 'Josette', voiture: 'Marcel' },
    heuresCreuses: { ete: [{ debut: 23, fin: 7 }], hiver: [{ debut: 23, fin: 7 }] },
    sommeil: [{ qui: 'Josette', debut: 22.5, fin: 7 }, { qui: 'Marcel', debut: 13, fin: 14.5 }],
    eau: [{ qui: 'Josette', heure: 8.5, litres: 55 }, { qui: 'Marcel', heure: 18.5, litres: 55 }],
    ballon: 100,
    voitureAbsente: [{ debut: 9.5, fin: 11.5 }],
    kwhVoitureParAn: DONNEES.voiture.valeur * 0.5, kwhMachine: lessive * 0.7,
    base: { ete: 5, hiver: 8 },
    profil: [2, 2, 2, 2, 2, 2, 2, 4, 5, 4, 4, 6, 8, 4, 4, 4, 4, 5, 7, 8, 7, 6, 4, 2],
  },
  diallo: {
    id: 'diallo', nom: 'Awa, Moussa et Inès', resume: 'Une infirmière de nuit et deux ados',
    defi: 'Awa dort le jour, et les ados vident le ballon.',
    gens: ['Awa', 'Moussa', 'Inès'],
    porteParole: { machine: 'Awa', ballon: 'Inès', voiture: 'Awa' },
    heuresCreuses: { ete: [{ debut: 1.5, fin: 7 }, { debut: 14, fin: 16.5 }], hiver: [{ debut: 1.5, fin: 7 }, { debut: 14, fin: 16.5 }] },
    sommeil: [{ qui: 'Awa', debut: 9, fin: 15 }, { qui: 'Inès', debut: 22, fin: 6.5 }],
    eau: [
      { qui: 'Inès', heure: 7, litres: 65 }, { qui: 'Awa', heure: 8.5, litres: 50 }, { qui: 'Moussa', heure: 21, litres: 80 },
    ],
    ballon: 150,
    voitureAbsente: [{ debut: 20, fin: 8.5 }],
    kwhVoitureParAn: DONNEES.voiture.valeur, kwhMachine: lessive * 1.2,
    base: { ete: 6, hiver: 9 },
    profil: [3, 2, 2, 2, 2, 2, 4, 6, 5, 2, 2, 2, 3, 2, 3, 5, 5, 6, 8, 9, 9, 8, 6, 4],
  },
};
export const LISTE_FOYERS: readonly Foyer[] = [FOYERS.martin, FOYERS.weber, FOYERS.diallo];
