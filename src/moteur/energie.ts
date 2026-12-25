// Énergie d'une journée type, en kWh. Aucune notion d'argent ici.
import { DONNEES } from '../donnees';
import { BASE_PAR_JOUR, JOURS_PAR_TOUR, PART_BASE, PART_SOLEIL, SIMULTANEITE } from './hypotheses';
import type { Appareil, Creneau, FluxPeriode, ModeBatterie, Periode, Saison, TotauxEnergie } from './types';

export const PERIODES: readonly Periode[] = ['matin', 'midi', 'soir', 'nuit'];
export type ParPeriode = Record<Periode, number>;

/** « soir » = lancé tard, en heures creuses. */
export const PERIODE_DU_CRENEAU: Record<Creneau, Periode> = { matin: 'matin', midi: 'midi', soir: 'nuit' };

const KWH_APPAREIL: Record<Appareil, number> = {
  machine: DONNEES.machine.valeur / 365,
  ballon: DONNEES.ballon.valeur / 365,
  voiture: DONNEES.voiture.valeur / 365,
};

/** Production d'une journée type, avant découpage. */
export function productionDuJour(saison: Saison, puissance: number, facteur: number): number {
  const part = saison === 'ete' ? DONNEES.partEte.valeur : 1 - DONNEES.partEte.valeur;
  return (puissance * DONNEES.productionAnnuelle.valeur * part * facteur) / JOURS_PAR_TOUR;
}

export function repartirProduction(saison: Saison, total: number): ParPeriode {
  const p = PART_SOLEIL[saison];
  return { matin: total * p.matin, midi: total * p.midi, soir: total * p.soir, nuit: total * p.nuit };
}

export function consommationDuJour(saison: Saison, appareils: Record<Appareil, Creneau>, voiture: boolean, facteurSoir = 1): ParPeriode {
  const base = BASE_PAR_JOUR[saison];
  const c: ParPeriode = {
    matin: base * PART_BASE.matin,
    midi: base * PART_BASE.midi,
    soir: base * PART_BASE.soir * facteurSoir,
    nuit: base * PART_BASE.nuit,
  };
  c[PERIODE_DU_CRENEAU[appareils.machine]] += KWH_APPAREIL.machine;
  c[PERIODE_DU_CRENEAU[appareils.ballon]] += KWH_APPAREIL.ballon;
  if (voiture) c[PERIODE_DU_CRENEAU[appareils.voiture]] += KWH_APPAREIL.voiture;
  return c;
}

/**
 * Quand la batterie a le droit d'alimenter la maison. « garder » vise les heures chères : la nuit, moins chère,
 * elle ne donne que ce que le matin suivant n'utilisera pas (voir `reserve`).
 */
const SERT: Record<ModeBatterie, Record<Periode, boolean>> = {
  garder: { matin: true, midi: true, soir: true, nuit: true },
  utiliser: { matin: true, midi: true, soir: true, nuit: true },
  vendre: { matin: false, midi: false, soir: false, nuit: false },
};

function derouler(production: ParPeriode, consommation: ParPeriode, capacite: number, mode: ModeBatterie, stockInitial: number): FluxPeriode[] {
  const rendement = DONNEES.rendementBatterie.valeur;
  let stock = stockInitial;
  // Ce que la maison demandera à la batterie au matin, avant que le soleil suffise.
  const besoinMatin = consommation.matin - SIMULTANEITE.matin * Math.min(production.matin, consommation.matin);
  return PERIODES.map((periode) => {
    const prod = production[periode];
    const conso = consommation[periode];
    const panneauxVersMaison = SIMULTANEITE[periode] * Math.min(prod, conso);
    const surplus = prod - panneauxVersMaison;
    const manque = conso - panneauxVersMaison;
    let panneauxVersBatterie = 0;
    let batterieVersMaison = 0;
    const charger = () => {
      if (mode === 'vendre') return;
      panneauxVersBatterie = Math.max(0, Math.min(surplus, (capacite - stock) / rendement));
      stock = Math.min(capacite, stock + panneauxVersBatterie * rendement);
    };
    const servir = () => {
      if (!SERT[mode][periode]) return;
      const reserve = mode === 'garder' && periode === 'nuit' ? besoinMatin : 0;
      batterieVersMaison = Math.min(manque, Math.max(0, stock - reserve));
      stock -= batterieVersMaison;
    };
    // Le matin, on a besoin de courant avant que le soleil monte ; ensuite le soleil passe d'abord.
    if (periode === 'matin') { servir(); charger(); } else { charger(); servir(); }
    return {
      periode, production: prod, consommation: conso, panneauxVersMaison, panneauxVersBatterie,
      panneauxVersReseau: surplus - panneauxVersBatterie, batterieVersMaison,
      reseauVersMaison: manque - batterieVersMaison,
      pertes: panneauxVersBatterie * (1 - rendement), stock,
    };
  });
}

/** Journée cyclique : la batterie finit la nuit avec ce qu'elle avait en commençant la matinée. */
export function simulerJournee(production: ParPeriode, consommation: ParPeriode, capacite: number, mode: ModeBatterie): FluxPeriode[] {
  const fin = (s: number) => derouler(production, consommation, capacite, mode, s)[3]!.stock;
  let s = 0;
  for (let i = 0; i < 12; i++) {
    const f = fin(s);
    if (Math.abs(f - s) < 1e-12) return derouler(production, consommation, capacite, mode, s);
    s = f;
  }
  // Cas lent : fin(s) − s décroît et change de signe entre 0 et la capacité, on resserre l'intervalle.
  let bas = s;
  let haut = capacite;
  for (let i = 0; i < 60; i++) {
    const m = (bas + haut) / 2;
    if (fin(m) > m) bas = m; else haut = m;
  }
  return derouler(production, consommation, capacite, mode, haut);
}

export function totaliser(flux: FluxPeriode[]): TotauxEnergie {
  const t: TotauxEnergie = { produite: 0, consommee: 0, solaireUtilisee: 0, stockee: 0, vendue: 0, achetee: 0, pertes: 0 };
  for (const f of flux) {
    t.produite += f.production;
    t.consommee += f.consommation;
    t.solaireUtilisee += f.panneauxVersMaison + f.batterieVersMaison;
    t.stockee += f.panneauxVersBatterie;
    t.vendue += f.panneauxVersReseau;
    t.achetee += f.reseauVersMaison;
    t.pertes += f.pertes;
  }
  return t;
}

export function multiplier(t: TotauxEnergie, n: number): TotauxEnergie {
  return {
    produite: t.produite * n, consommee: t.consommee * n, solaireUtilisee: t.solaireUtilisee * n,
    stockee: t.stockee * n, vendue: t.vendue * n, achetee: t.achetee * n, pertes: t.pertes * n,
  };
}
