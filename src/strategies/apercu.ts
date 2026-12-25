// Estimer un tour sans le jouer : les mêmes formules que `jouer`, pour une heure ou une autre, en quelques microsecondes.
import { effetEvenement } from '../evenements/index';
import { installer } from '../moteur/achats';
import { facteurMeteo } from '../moteur/alea';
import { factureReference, fraisVente } from '../moteur/economie';
import { appareilDuFoyer, consommationDuJour, echangesDuJour, pasCreux, productionDuJour, repartirProduction } from '../moteur/energie';
import { CONFORT_EVENEMENT, confort, facteurFamille, moralSuivant } from '../moteur/famille';
import { FOYERS, JOURS, SOLEIL, empechement, penible, saisonDuTour } from '../moteur/index';
import type { Achat, Appareil, Etat, FoyerId, Heure, Meteo, ModeBatterie, Saison } from '../moteur/index';
import { APPAREILS, HEURES } from './partie';

export type Heures = Record<Appareil, Heure>;
export type Poids = Partial<Record<Meteo, number>>;

/** Ce que vaut un point de moral, en euros : une famille fatiguée consomme plus aux tours suivants. Réglé en simulant. */
export const REGLAGES = { valeurMoral: 1, moralUtile: 85 };

export interface Apercu {
  saison: Saison;
  /** gain moyen de la saison, en € */
  gain: (heures: Heures, mode: ModeBatterie) => number;
  /** le gain, plus ce que le moral vaudra ensuite */
  note: (heures: Heures, mode: ModeBatterie) => number;
}

/** Le tour à venir, événement et achat compris, sous plusieurs météos pondérées. */
export function apercu(etat: Etat, achat: Achat | null, evenement: string | null, poids: Poids): Apercu {
  const saison = saisonDuTour(etat.tour);
  const { foyer } = etat;
  const type = etat.evenement?.type ?? null;
  const e: Etat = { ...etat, interne: { ...etat.interne } };
  const effet = evenement === null ? null : effetEvenement(etat, evenement);
  if (effet) {
    e.prixPlein *= 1 + effet.hausseprix;
    e.prixCreux *= 1 + effet.hausseprix;
    e.batterie = effet.batterieRemplacee ? e.batterieNeuve : e.batterie * effet.facteurBatterie;
  }
  if (achat) installer(e, achat);
  const fixe = (e.interne.santePanneaux ?? 1) * (effet?.facteurProduction ?? 1);
  const cas = (Object.entries(poids) as [Meteo, number][]).filter(([, p]) => p > 0).map(([m, p]) => ({
    p, production: repartirProduction(saison, productionDuJour(saison, e.puissance, facteurMeteo(saison, m, type) * fixe)),
  }));
  const prix = { plein: e.prixPlein, creux: e.prixCreux, vente: e.prixVente };
  const constante = factureReference(foyer, saison, e.voiture, prix) - fraisVente(saison);
  const creux = pasCreux(foyer, saison);
  const soir = (effet?.facteurConsoSoir ?? 1) * facteurFamille(etat.moral);
  const jours = JOURS[saison];
  const gain = (heures: Heures, mode: ModeBatterie): number => {
    const consommation = consommationDuJour(foyer, saison, heures, e.voiture, soir);
    let total = 0;
    for (const { p, production } of cas) {
      const j = echangesDuJour(production, consommation, creux, e.batterie, mode);
      total += p * (constante + jours * (j.vendu * prix.vente - j.achatPlein * prix.plein - j.achatCreux * prix.creux));
    }
    return total;
  };
  const effetFixe = CONFORT_EVENEMENT[evenement ?? ''] ?? 0;
  const note = (heures: Heures, mode: ModeBatterie): number => {
    const bien = APPAREILS.reduce((s, a) => s + (a === 'voiture' && !e.voiture ? 0 : confort(foyer, a, saison, heures[a])), effetFixe);
    return gain(heures, mode) + REGLAGES.valeurMoral * Math.min(REGLAGES.moralUtile, moralSuivant(etat.moral, bien));
  };
  return { saison, gain, note };
}

const candidates = new Map<string, readonly Heure[]>();
/**
 * Les départs qui ont une raison d'être : début et fin de chaque plage creuse, puis toutes les heures autour du soleil.
 * Jamais une heure pénible ni impossible : l'argent gagné ne vaut pas une maison réveillée ou une douche froide.
 */
export function heuresUtiles(foyer: FoyerId, a: Appareil, saison: Saison): readonly Heure[] {
  const cle = foyer + a + saison;
  let liste = candidates.get(cle);
  if (!liste) {
    const { duree } = appareilDuFoyer(FOYERS[foyer], a, saison);
    const dans = (h: number): Heure => (h + 24) % 24;
    const plages = FOYERS[foyer].heuresCreuses[saison].flatMap((p) => [p.debut, dans(p.debut + 1), dans(p.fin - duree)]);
    const fort = HEURES.filter((h) => Number.isInteger(h) && SOLEIL[saison][h * 2]! > 0.03).map((h) => dans(h - Math.floor(duree / 2)));
    const possible = (h: Heure): boolean => !empechement({ moral: 0, foyer }, a, saison, h) && !penible(foyer, a, saison, h);
    liste = [...new Set([...plages, ...fort])].filter(possible).sort((x, y) => x - y);
    // Sécurité : une famille aux horaires impossibles garde au moins une heure jouable.
    if (!liste.length) liste = HEURES.filter((h) => !empechement({ moral: 0, foyer }, a, saison, h));
    candidates.set(cle, liste);
  }
  return liste;
}

