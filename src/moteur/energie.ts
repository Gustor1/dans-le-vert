// Énergie d'une journée type, en kWh, demi-heure par demi-heure. Aucune notion d'argent ici.
import { DONNEES } from '../donnees';
import { foyerDe, type Foyer } from './foyers';
import { dureeBallon, kwhBallon } from './eau';
import { dansPlages, NB_PAS, pasDeLHeure, periodeDuPas, PREMIER_PAS } from './horloge';
import { CIELS, DUREE_MACHINE, DUREE_VOITURE, JOURS, LISSAGE, SIMULTANEITE } from './hypotheses';
import { SOLEIL } from './soleil';
import type { Appareil, FluxPeriode, FoyerId, Heure, ModeBatterie, Periode, Saison, TotauxEnergie } from './types';

export const PERIODES: readonly Periode[] = ['matin', 'midi', 'soir', 'nuit'];
/** 48 valeurs, de 0 h à 24 h. */
export type Courbe = Float64Array;
type Heures = Record<Appareil, Heure>;
const PERIODE_DU_PAS: readonly Periode[] = Array.from({ length: NB_PAS }, (_, i) => periodeDuPas(i));

/** Production d'une journée type, avant découpage. */
export function productionDuJour(saison: Saison, puissance: number, facteur: number): number {
  const part = saison === 'ete' ? DONNEES.partEte.valeur : 1 - DONNEES.partEte.valeur;
  return (puissance * DONNEES.productionAnnuelle.valeur * part * facteur) / JOURS[saison];
}
export function repartirProduction(saison: Saison, total: number): Courbe {
  const c = new Float64Array(NB_PAS), parts = SOLEIL[saison];
  for (let i = 0; i < NB_PAS; i++) c[i] = parts[i]! * total;
  return c;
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
    const f = foyerDe(foyer);
    const somme = f.profil[saison].reduce((s, x) => s + x, 0);
    r = {
      base: Float64Array.from({ length: NB_PAS }, (_, i) => (f.base[saison] * f.profil[saison][i >> 1]!) / somme / 2),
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
    const { kwh, duree } = appareilDuFoyer(foyerDe(foyer), a, saison);
    const n = Math.round(duree * 2), debut = pasDeLHeure(heures[a]);
    for (let k = 0, i = debut; k < n; k++, i = i + 1 === NB_PAS ? 0 : i + 1) c[i]! += kwh / n;
  };
  poser('machine');
  poser('ballon');
  if (voiture) poser('voiture');
  return c;
}

export interface Echanges { vendu: number; achatPlein: number; achatCreux: number }
export interface Journee extends Echanges { flux: FluxPeriode[] }

// Tampons du dernier calcul, une valeur par demi-heure : évite d'allouer à chaque essai (le pilotage en fait des centaines).
const DIRECT = new Float64Array(NB_PAS), SURPLUS = new Float64Array(NB_PAS), MANQUE = new Float64Array(NB_PAS);
const ENTREE = new Float64Array(NB_PAS), SORTIE = new Float64Array(NB_PAS), STOCK = new Float64Array(NB_PAS);
const RESERVE = new Float64Array(NB_PAS);
/** Petits manques de quelques minutes, que la batterie ne rattrape pas (voir `lisse`). */
const BREF = new Float64Array(NB_PAS);

/** Une journée de batterie en partant de ce stock ; rend le stock de fin. */
function passer(depart: number, creux: Uint8Array, capacite: number, rendement: number): number {
  let stock = depart;
  for (let k = 0, i = PREMIER_PAS; k < NB_PAS; k++, i = i + 1 === NB_PAS ? 0 : i + 1) {
    const surplus = SURPLUS[i]!;
    let entree = 0;
    if (surplus > 0) {
      entree = Math.max(0, Math.min(surplus, (capacite - stock) / rendement));
      stock = Math.min(capacite, stock + entree * rendement);
    }
    const sortie = Math.min(MANQUE[i]! - BREF[i]!, Math.max(0, stock - (creux[i] ? RESERVE[i]! : 0)));
    stock -= sortie;
    ENTREE[i] = entree;
    SORTIE[i] = sortie;
    STOCK[i] = stock;
  }
  return stock;
}

/**
 * garder : le surplus charge la batterie. Elle sert d'abord aux heures pleines ; en heures creuses, elle ne donne
 * que ce que les heures pleines suivantes n'utiliseront pas avant le prochain surplus de soleil.
 * Journée cyclique : la batterie finit la journée avec ce qu'elle avait en la commençant.
 */
function calculerJournee(production: Courbe, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie, lisse = 1): void {
  const rendement = DONNEES.rendementBatterie.valeur;
  for (let i = 0; i < NB_PAS; i++) {
    const direct = SIMULTANEITE * Math.min(production[i]!, consommation[i]!);
    DIRECT[i] = direct;
    SURPLUS[i] = production[i]! - direct;
    MANQUE[i] = consommation[i]! - direct;
    BREF[i] = (1 - lisse) * (Math.min(production[i]!, consommation[i]!) - direct);
  }
  if (mode !== 'garder' || capacite <= 0) {
    ENTREE.fill(0);
    SORTIE.fill(0);
    STOCK.fill(0);
    return;
  }
  let r = 0;
  for (let k = 2 * NB_PAS - 1; k >= 0; k--) {
    const i = k % NB_PAS;
    RESERVE[i] = r; // besoin cher à venir, après cette demi-heure
    if (SURPLUS[i]! * rendement > MANQUE[i]!) r = 0;
    else if (!creux[i]) r += MANQUE[i]!;
  }
  let s = 0;
  for (let i = 0; i < 8; i++) {
    const f = passer(s, creux, capacite, rendement);
    if (f === s) return; // déjà cyclique : les tampons sont bons
    const proche = Math.abs(f - s) < 1e-10;
    s = f;
    if (proche) { passer(s, creux, capacite, rendement); return; }
  }
  let bas = 0, haut = capacite;
  for (let i = 0; i < 45; i++) { const m = (bas + haut) / 2; if (passer(m, creux, capacite, rendement) > m) bas = m; else haut = m; }
  passer(haut, creux, capacite, rendement);
}

/** Seulement les kWh achetés et vendus : assez pour compter les euros, bien plus rapide que simulerJournee. */
export function echangesDuJour(production: Courbe, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie, lisse = 1): Echanges {
  calculerJournee(production, consommation, creux, capacite, mode, lisse);
  let vendu = 0, achatPlein = 0, achatCreux = 0;
  for (let i = 0; i < NB_PAS; i++) {
    vendu += SURPLUS[i]! - ENTREE[i]!;
    if (creux[i]) achatCreux += MANQUE[i]! - SORTIE[i]!;
    else achatPlein += MANQUE[i]! - SORTIE[i]!;
  }
  return { vendu, achatPlein, achatCreux };
}

/** `lisse` : part des petits décalages de quelques minutes que la batterie rattrape. */
export function simulerJournee(production: Courbe, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie, lisse = 1): Journee {
  return moyenneDesJours([production], consommation, creux, capacite, mode, lisse);
}
function moyenneDesJours(productions: readonly Courbe[], consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie, lisse: number): Journee {
  const rendement = DONNEES.rendementBatterie.valeur, n = productions.length;
  const flux = {} as Record<Periode, FluxPeriode>;
  for (const periode of PERIODES) {
    flux[periode] = { periode, production: 0, consommation: 0, panneauxVersMaison: 0, panneauxVersBatterie: 0, panneauxVersReseau: 0,
      batterieVersMaison: 0, reseauVersMaison: 0, achatCreux: 0, pertes: 0, stock: 0 };
  }
  for (const production of productions) {
    calculerJournee(production, consommation, creux, capacite, mode, lisse);
    for (let i = 0; i < NB_PAS; i++) {
      const entree = ENTREE[i]! / n, sortie = SORTIE[i]! / n, achete = MANQUE[i]! / n - sortie;
      const f = flux[PERIODE_DU_PAS[i]!];
      f.production += production[i]! / n;
      f.consommation += consommation[i]! / n;
      f.panneauxVersMaison += DIRECT[i]! / n;
      f.panneauxVersBatterie += entree;
      f.panneauxVersReseau += SURPLUS[i]! / n - entree;
      f.batterieVersMaison += sortie;
      f.reseauVersMaison += achete;
      if (creux[i]) f.achatCreux += achete;
      f.pertes += entree * (1 - rendement);
      if (PERIODE_DU_PAS[(i + 1) % NB_PAS] !== PERIODE_DU_PAS[i]) f.stock += STOCK[i]! / n; // en fin de période
    }
  }
  const liste = PERIODES.map((p) => flux[p]);
  const somme = (cle: 'panneauxVersReseau' | 'achatCreux' | 'reseauVersMaison'): number => liste.reduce((t, f) => t + f[cle], 0);
  return { flux: liste, vendu: somme('panneauxVersReseau'), achatCreux: somme('achatCreux'), achatPlein: somme('reseauVersMaison') - somme('achatCreux') };
}

/** La production de chaque sorte de jour, pour une moyenne de `total` kWh par jour. */
const recents: Record<Saison, Map<number, Courbe[]>> = { ete: new Map(), hiver: new Map() };
function ciels(saison: Saison, total: number): Courbe[] {
  // On essaie des dizaines d'heures sous le même soleil : inutile de refaire les courbes à chaque fois.
  const connus = recents[saison];
  let c = connus.get(total);
  if (!c) {
    if (connus.size > 200) connus.clear();
    connus.set(total, c = CIELS[saison].map((part) => repartirProduction(saison, total * part)));
  }
  return c;
}

/** Le jour moyen d'une saison qui mélange jours clairs, moyens et sombres. Une moyenne de journées équilibrées reste équilibrée. */
export const simulerSaison = (saison: Saison, total: number, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie): Journee =>
  moyenneDesJours(ciels(saison, total), consommation, creux, capacite, mode, LISSAGE);
/** Les échanges de `simulerSaison`, sans le détail. */
export function echangesSaison(saison: Saison, total: number, consommation: Courbe, creux: Uint8Array, capacite: number, mode: ModeBatterie): Echanges {
  const jours = ciels(saison, total), r = { vendu: 0, achatPlein: 0, achatCreux: 0 };
  for (const p of jours) {
    const j = echangesDuJour(p, consommation, creux, capacite, mode, LISSAGE);
    r.vendu += j.vendu / jours.length;
    r.achatPlein += j.achatPlein / jours.length;
    r.achatCreux += j.achatCreux / jours.length;
  }
  return r;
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
