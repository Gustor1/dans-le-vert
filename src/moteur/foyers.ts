// Les trois familles du jeu. Personnes inventées ; horaires d'heures creuses calqués sur les exemples publiés par la CRE
// (annexe « Focus sur l'évolution du placement des heures creuses », février 2025).
import { DONNEES } from '../donnees';
import type { Appareil, FoyerId, Heure, Plage, Saison, Souche } from './types';

export interface Dormeur extends Plage { qui: string }
export interface MomentEau { qui: string; heure: Heure; /** litres d'eau à 40 °C */ litres: number; bain?: boolean }
export interface Foyer {
  id: FoyerId;
  souche: Souche;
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
  /** kWh de chaleur pour 1 kWh de courant : 1 pour un ballon électrique, plus pour un thermodynamique */
  cop: number;
  /** heures d'avant le jeu, déjà en heures creuses la nuit : celles de la maison témoin */
  reference: Record<Appareil, Heure>;
  /** une heure de journée où personne ne dort */
  machineDepart: Heure;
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

export const FOYERS: Record<Souche, Foyer> = {
  martin: {
    id: 'martin', souche: 'martin', cop: 1, reference: { machine: 4, ballon: 2, voiture: 2 }, machineDepart: 18,
    nom: 'Nora, Paul et Lili', resume: 'Travail et école la journée',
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
    id: 'weber', souche: 'weber', cop: 1, reference: { machine: 5, ballon: 3, voiture: 3 }, machineDepart: 10,
    nom: 'Josette et Marcel', resume: 'Retraités, à la maison toute la journée',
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
    id: 'diallo', souche: 'diallo', cop: 1, reference: { machine: 5, ballon: 2, voiture: 14 }, machineDepart: 18,
    nom: 'Awa, Moussa et Inès', resume: 'Une infirmière de nuit et deux ados',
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

// ---------------------------------------------------------------- la vie change la maison

const HEURES_DU_JOUR = Array.from({ length: 24 }, (_, h) => h);
const SAISONS = ['ete', 'hiver'] as const;
/** Ajoute (ou retire) des kWh par jour, répartis entre deux heures, à la consommation de base. */
function poser(f: Foyer, kwh: Partial<Record<Saison, number>>, debut: number, fin: number): Foyer {
  const base = { ...f.base }, profil = { ...f.profil };
  for (const s of SAISONS) {
    const plus = kwh[s] ?? 0;
    if (!plus) continue;
    const somme = f.profil[s].reduce((a, b) => a + b, 0);
    const heures = HEURES_DU_JOUR.map((h) => (f.base[s] * f.profil[s][h]!) / somme + (h >= debut && h < fin ? plus / (fin - debut) : 0));
    base[s] = heures.reduce((a, b) => a + b, 0);
    profil[s] = heures;
  }
  return { ...f, base, profil };
}
const toute = (n: number): Record<Saison, number> => ({ ete: n, hiver: n });
const fois = (f: Foyer, n: number): Foyer => ({ ...f, base: { ete: f.base.ete * n, hiver: f.base.hiver * n } });
const arrive = (f: Foyer, qui: string, sommeil: Plage[], eau: Omit<MomentEau, 'qui'>): Foyer => ({
  ...f, gens: [...f.gens, qui], sommeil: [...f.sommeil, ...sommeil.map((p) => ({ qui, ...p }))], eau: [...f.eau, { qui, ...eau }],
});
function part(f: Foyer, qui: string): Foyer {
  const gens = f.gens.filter((g) => g !== qui);
  const parole = (a: Appareil, sinon: string): string => (f.porteParole[a] === qui ? sinon : f.porteParole[a]);
  const dormeur = f.sommeil.find((d) => d.qui !== qui)?.qui ?? gens[0]!, baigneur = f.eau.find((e) => e.qui !== qui)?.qui ?? gens[0]!;
  return {
    ...f, gens, sommeil: f.sommeil.filter((d) => d.qui !== qui), eau: f.eau.filter((e) => e.qui !== qui),
    porteParole: { machine: parole('machine', dormeur), ballon: parole('ballon', baigneur), voiture: parole('voiture', gens[0]!) },
  };
}
const PART_VELO = 0.2;
const lave = (f: Foyer, n: number): Foyer => ({ ...f, kwhMachine: f.kwhMachine * n });
/** Part de la machine qui vient du sèche-linge, d'après les moyennes de l'ADEME : 181 kWh sur 413. */
const SECHE_LINGE = 181 / 413;

/**
 * Ce qui peut changer dans une maison. Les kWh sont des hypothèses de JEU, sauf ceux tirés de DONNEES.
 * Les faits de la vie touchent aussi la maison témoin ; les gestes et les envies, seulement la tienne.
 */
const CHANGEMENTS: Record<string, (f: Foyer) => Foyer> = {
  // faits de la vie
  tele: (f) => poser(f, toute(0.6), 9, 17),
  bebe: (f) => lave(poser(arrive(f, 'Tom', [{ debut: 20, fin: 7 }, { debut: 13, fin: 15 }], { heure: 18.5, litres: 25, bain: true }), toute(0.6), 8, 20), 1.35),
  ado: (f) => poser({
    ...f,
    eau: f.eau.map((e) => (e.qui === 'Lili' ? { qui: 'Lili', heure: 19.5, litres: DONNEES.doucheLongue.valeur } : e)),
    // Lili se couche plus tard, et Tom ne fait plus la sieste.
    sommeil: f.sommeil.filter((d) => !(d.qui === 'Tom' && d.debut === 13)).map((d) => (d.qui === 'Lili' ? { ...d, debut: 22 } : d)),
  }, toute(0.4), 18, 23),
  'depart-lili': (f) => lave(fois(part(f, 'Lili'), 0.88), 0.85),
  petits: (f) => poser(f, toute(0.8), 10, 16),
  claire: (f) => lave(poser(arrive(f, 'Claire', [{ debut: 23, fin: 6.5 }], { heure: 7, litres: 60 }), toute(1.2), 17, 23), 1.3),
  binta: (f) => lave(poser(arrive(f, 'Binta', [{ debut: 21.5, fin: 6 }], { heure: 10.5, litres: 45 }), toute(0.9), 9, 18), 1.15),
  jour: (f) => ({
    ...f,
    sommeil: f.sommeil.map((d) => (d.qui === 'Awa' ? { qui: 'Awa', debut: 22.5, fin: 6 } : d)),
    eau: f.eau.map((e) => (e.qui === 'Awa' ? { ...e, heure: 6.5 } : e)),
    voitureAbsente: [{ debut: 7.5, fin: 18 }],
    reference: { ...f.reference, voiture: 2 },
  }),
  'depart-claire': (f) => lave(poser(part(f, 'Claire'), toute(-1.2), 17, 23), 1 / 1.3),
  'frigo-neuf': (f) => poser(f, toute((DONNEES.frigoNeuf.valeur - DONNEES.frigo.valeur) / 365), 0, 24),
  'depart-moussa': (f) => lave(fois(part(f, 'Moussa'), 0.87), 0.85),
  // gestes et envies
  'grand-midi': (f) => poser(poser(f, toute(-0.5), 19, 21), toute(0.5), 12, 14),
  corde: (f) => lave(f, 1 - SECHE_LINGE),
  piscine: (f) => poser(f, { ete: DONNEES.piscine.valeur / 214 }, 10, 18),
  pommeau: (f) => ({ ...f, eau: f.eau.map((e) => (e.bain ? e : { ...e, litres: e.litres * 0.6 })) }),
  linge: (f) => lave(f, 1.15),
  'frigo-sobre': (f) => poser(f, toute((DONNEES.frigoSobre.valeur - DONNEES.frigoNeuf.valeur) / 365), 0, 24),
  four: (f) => poser(f, toute(0.3), 11, 13),
  frigo2: (f) => poser(f, toute(DONNEES.frigo.valeur / 365), 0, 24),
  'atelier-jour': (f) => poser(f, toute(0.7), 15, 18),
  'atelier-soir': (f) => poser(f, toute(0.7), 19, 22),
  radiateur: (f) => poser(f, { hiver: 2.5 }, 14, 18),
  'jeux-jour': (f) => poser(f, toute(0.9), 14, 18),
  'jeux-soir': (f) => poser(f, toute(0.9), 20, 24),
  clim: (f) => poser(f, { ete: DONNEES.clim.valeur / 214 }, 13, 22),
  // un trajet en voiture sur cinq se fait à vélo
  velo: (f) => poser({ ...f, kwhVoitureParAn: f.kwhVoitureParAn * (1 - PART_VELO) },
    toute((f.kwhVoitureParAn * PART_VELO * DONNEES.veloCent.valeur) / DONNEES.voitureCent.valeur / 365), 0, 24),
  thermo: (f) => ({ ...f, cop: DONNEES.copThermo.valeur }),
};

const connus = new Map<FoyerId, Foyer>(Object.entries(FOYERS));
/** La famille telle qu'elle est maintenant, avec tout ce qui lui est arrivé. */
export function foyerDe(id: FoyerId): Foyer {
  let f = connus.get(id);
  if (!f) {
    const coupe = id.lastIndexOf('+');
    const change = CHANGEMENTS[id.slice(coupe + 1)];
    if (coupe < 0 || !change) throw new Error(`Famille inconnue : ${id}`);
    connus.set(id, f = { ...change(foyerDe(id.slice(0, coupe))), id });
  }
  return f;
}
export const aVecu = (id: FoyerId, quoi: string): boolean => id.split('+').includes(quoi);
const ORDRE = Object.keys(CHANGEMENTS);
/** Toujours rangés dans le même ordre : deux maisons qui ont vécu la même chose sont la même maison. */
export function ajouter(id: FoyerId, ...quoi: readonly string[]): FoyerId {
  const [souche, ...deja] = id.split('+');
  return [souche, ...[...new Set([...deja, ...quoi])].sort((a, b) => ORDRE.indexOf(a) - ORDRE.indexOf(b))].join('+');
}
export const retirer = (id: FoyerId, quoi: string): FoyerId => id.split('+').filter((x) => x !== quoi).join('+');
export const soucheDe = (id: FoyerId): Souche => foyerDe(id).souche;
