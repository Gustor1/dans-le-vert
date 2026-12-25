// Énergie d'une journée type, en kWh, demi-heure par demi-heure. Aucune notion d'argent ici.
import { DONNEES } from '../donnees';
import { FOYERS, type Foyer } from './foyers';
import { dureeBallon, kwhBallon } from './eau';
import { dansPlages, modulo, NB_PAS, pasDeLHeure, periodeDuPas, PREMIER_PAS } from './horloge';
import { DUREE_MACHINE, DUREE_VOITURE, JOURS, SIMULTANEITE } from './hypotheses';
import { SOLEIL } from './soleil';
import type { Appareil, FluxPeriode, FoyerId, Heure, ModeBatterie, Periode, Saison, TotauxEnergie } from './types';

export const PERIODES: readonly Periode[] = ['matin', 'midi', 'soir', 'nuit'];
/** 48 valeurs, de 0 h à 24 h. */
export type Courbe = Float64Array;
type Heures = Record<Appareil, Heure>;

/** Production d'une journée type, avant découpage. */
export function productionDuJour(saison: Saison, puissance: number, facteur: number): number {
  const part = saison === 'ete' ? DONNEES.partEte.valeur : 1 - DONNEES.partEte.valeur;
  return (puissance * DONNEES.productionAnnuelle.valeur * part * facteur) / JOURS[saison];
}
export function repartirProduction(saison: Saison, total: number): Courbe {
  return Float64Array.from(SOLEIL[saison], (p) => p * total);
}

/** kWh et durée (en heures) de chaque appareil. */
export function appareilDuFoyer(f: Foyer, a: Appareil, saison: Saison): { kwh: number; duree: number } {
  if (a === 'machine') return { kwh: f.kwhMachine, duree: DUREE_MACHINE };
  if (a === 'ballon') return { kwh: kwhBallon(f, saison), duree: dureeBallon(f, saison) };
  return { kwh: f.kwhVoitureParAn / 365, duree: DUREE_VOITURE };
}

const bases = new Map<string, { base: Courbe; soir: Uint8Array; creux: Uint8Array }>();
function fixe(foyer: FoyerId, saison: Saison) {
  const cle = foyer + saison;
  let r = bases.get(cle);
  if (!r) {
    const f = FOYERS[foyer];
    const somme = f.profil.reduce((s, x) => s + x, 0);
    r = {
      base: Float64Array.from({ length: NB_PAS }, (_, i) => (f.base[saison] * f.profil[i >> 1]!) / somme / 2),
      soir: Uint8Array.from({ length: NB_PAS }, (_, i) => (periodeDuPas(i) === 'soir' ? 1 : 0)),
      creux: Uint8Array.from({ length: NB_PAS }, (_, i) => (dansPlages(i / 2, f.heuresCreuses[saison]) ? 1 : 0)),
    };
    bases.set(cle, r);
  }
  return r;
}
/** 1 si la demi-heure est en heures creuses. */
export const pasCreux = (foyer: FoyerId, saison: Saison): Uint8Array => fixe(foyer, saison).creux;

export function consommationDuJour(foyer: FoyerId, saison: Saison, heures: Heures, voiture: boolean, facteurSoir = 1): Courbe {
  const { base, soir } = fixe(foyer, saison);
  const c = new Float64Array(NB_PAS);
  for (let i = 0; i < NB_PAS; i++) c[i] = base[i]! * (soir[i] ? facteurSoir : 1);
  const poser = (a: Appareil): void => {
    const { kwh, duree } = appareilDuFoyer(FOYERS[foyer], a, saison);
    const n = Math.round(duree * 2), debut = pasDeLHeure(heures[a]);
    for (let k = 0; k < n; k++) c[modulo(debut + k)]! += kwh / n;
  };
  poser('machine');
  poser('ballon');
  if (voiture) poser('voiture');
  return c;
}

export interface Journee { flux: FluxPeriode[]; vendu: number; achatPlein: number; achatCreux: number }

/**
 * garder : le surplus charge la batterie. Elle sert d'abord aux heures pleines ; en heures creuses, elle ne donne
 * que ce que les heures pleines suivantes n'utiliseront pas avant le prochain surplus de soleil.
 * Journée cyclique : la batterie finit la journée avec ce qu'elle avait en la commençant.
 */
export function simulerJournee(production: Courbe, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie): Journee {
  const rendement = DONNEES.rendementBatterie.valeur;
  const active = mode === 'garder' && capacite > 0;
  const reserve = new Float64Array(NB_PAS);
  if (active) {
    let r = 0;
    for (let k = 2 * NB_PAS - 1; k >= 0; k--) {
      const i = k % NB_PAS;
      reserve[i] = r; // besoin cher à venir, après cette demi-heure
      const direct = SIMULTANEITE * Math.min(production[i]!, consommation[i]!);
      const surplus = production[i]! - direct, manque = consommation[i]! - direct;
      if (surplus * rendement > manque) r = 0;
      else if (!creux[i]) r += manque;
    }
  }
  const flux: Record<Periode, FluxPeriode> = {} as Record<Periode, FluxPeriode>;
  const passer = (depart: number, noter: boolean): number => {
    let stock = depart;
    if (noter) for (const periode of PERIODES) {
      flux[periode] = { periode, production: 0, consommation: 0, panneauxVersMaison: 0, panneauxVersBatterie: 0, panneauxVersReseau: 0,
        batterieVersMaison: 0, reseauVersMaison: 0, achatCreux: 0, pertes: 0, stock: 0 };
    }
    for (let k = 0; k < NB_PAS; k++) {
      const i = (PREMIER_PAS + k) % NB_PAS;
      const prod = production[i]!, conso = consommation[i]!;
      const direct = SIMULTANEITE * Math.min(prod, conso);
      const surplus = prod - direct, manque = conso - direct;
      let entree = 0, sortie = 0;
      if (active) {
        entree = Math.max(0, Math.min(surplus, (capacite - stock) / rendement));
        stock = Math.min(capacite, stock + entree * rendement);
        sortie = Math.min(manque, Math.max(0, stock - (creux[i] ? reserve[i]! : 0)));
        stock -= sortie;
      }
      if (!noter) continue;
      const f = flux[periodeDuPas(i)];
      f.production += prod;
      f.consommation += conso;
      f.panneauxVersMaison += direct;
      f.panneauxVersBatterie += entree;
      f.panneauxVersReseau += surplus - entree;
      f.batterieVersMaison += sortie;
      f.reseauVersMaison += manque - sortie;
      if (creux[i]) f.achatCreux += manque - sortie;
      f.pertes += entree * (1 - rendement);
      f.stock = stock;
    }
    return stock;
  };
  let s = 0;
  if (active) {
    let trouve = false;
    for (let i = 0; i < 8 && !trouve; i++) {
      const f = passer(s, false);
      trouve = Math.abs(f - s) < 1e-10;
      s = f;
    }
    if (!trouve) {
      let bas = 0, haut = capacite;
      for (let i = 0; i < 45; i++) { const m = (bas + haut) / 2; if (passer(m, false) > m) bas = m; else haut = m; }
      s = haut;
    }
  }
  passer(s, true);
  const liste = PERIODES.map((p) => flux[p]);
  const creuses = liste.reduce((n, f) => n + f.achatCreux, 0);
  return {
    flux: liste,
    vendu: liste.reduce((n, f) => n + f.panneauxVersReseau, 0),
    achatCreux: creuses,
    achatPlein: liste.reduce((n, f) => n + f.reseauVersMaison, 0) - creuses,
  };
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
