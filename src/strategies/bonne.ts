// La « bonne stratégie » de l'écran de fin. Elle ne triche pas : elle ne voit que la prévision du tour,
// et prépare ses achats sur d'autres années possibles, jamais sur la météo de la partie en cours.
import { aVecu, achatRefuse, empechement, jouer, nouvellePartie, offres, penible, saisonDuTour, NB_TOURS } from '../moteur/index';
import type { Achat, Choix, Etat, FoyerId, Meteo, ModeBatterie } from '../moteur/index';
import { meteoDuTour, probabilites as probabilitesDuTour } from '../moteur/alea';
import { apercu, heuresUtiles } from './apercu';
import type { Heures, Poids } from './apercu';
import { MODES, assainir, optionParDefaut, peutAcheter } from './partie';
import { reglageAttentif } from './politiques';

const SANS_PHRASE = { phrase: false };
const METEOS: readonly Meteo[] = ['soleil', 'nuages', 'gris'];
/** Mondes imaginaires servant à comparer des plans. Loin des graines tirées pour les joueurs. */
const MONDES = [900001, 900002, 900003, 900004, 900005, 900006, 900007, 900008];

/** Probabilité de chaque météo quand on ne connaît que la prévision et sa confiance. */
export function probabilitesMeteo(etat: Etat): Record<Meteo, number> {
  const p = probabilitesDuTour(saisonDuTour(etat.tour), etat.evenement?.type ?? null);
  const { meteo, confiance } = etat.prevision;
  const reste = 1 - p[meteo];
  const r = {} as Record<Meteo, number>;
  for (const m of METEOS) r[m] = m === meteo ? confiance : ((1 - confiance) * p[m]) / reste;
  return r;
}

export interface Reglage { heures: Heures; batterie: ModeBatterie }

/** Meilleur réglage attendu, un appareil après l'autre, le plus gros d'abord : les heures utiles, puis on affine à la demi-heure. */
export function meilleurReglage(etat: Etat, achat: Achat | null, evenement: string | null, poids: Poids, fin = true): Reglage {
  const vue = apercu(etat, achat ? [achat] : [], evenement, poids);
  const { saison } = vue;
  const { foyer } = etat;
  let heures = reglageAttentif(etat).appareils;
  let batterie: ModeBatterie = 'garder';
  let mieux = -Infinity;
  const essayer = (h: Heures, b: ModeBatterie): void => {
    const n = vue.note(h, b);
    if (n > mieux + 1e-9) { mieux = n; heures = h; batterie = b; }
  };
  const ordre = etat.voiture ? (['voiture', 'ballon', 'machine'] as const) : (['ballon', 'machine'] as const);
  for (const a of ordre) if (penible(foyer, a, saison, heures[a])) heures = { ...heures, [a]: heuresUtiles(foyer, a, saison)[0]! };
  essayer(heures, batterie);
  for (let passe = 0; passe < 2; passe++) {
    const avant = mieux;
    for (const a of ordre) for (const h of heuresUtiles(foyer, a, saison)) if (h !== heures[a]) essayer({ ...heures, [a]: h }, batterie);
    if (mieux === avant) break;
  }
  if (!fin) return { heures, batterie };
  for (let passe = 0; passe < 3; passe++) {
    const avant = mieux;
    for (const a of ordre) for (const d of [-1, -0.5, 0.5, 1]) {
      const h = (heures[a] + d + 24) % 24;
      if (!empechement({ moral: 0, foyer }, a, saison, h) && !penible(foyer, a, saison, h)) essayer({ ...heures, [a]: h }, batterie);
    }
    if (mieux === avant) break;
  }
  for (const m of MODES) if (m !== batterie) essayer(heures, m);
  return { heures, batterie };
}

/**
 * Nombre d'achats de chaque sorte, faits dès que la banque le permet : panneaux, puis pilotage, puis batterie.
 * Une recherche libre du calendrier, tour par tour, ne trouve pas mieux que cet ordre et ce rythme.
 */
export interface Plan { kit: number; panneau: number; batterie: number; pilotage: number; thermo: number }
/** Plus rien après l'année 12 : trop tard pour rembourser. */
const DERNIER_ACHAT = 23;
type Fait = Plan;
const faits = (etat: Etat): Fait => {
  const f: Fait = { kit: 0, panneau: 0, batterie: 0, pilotage: 0, thermo: 0 };
  for (const b of etat.historique) for (const a of b.choix.achats) if (a in f) f[a as keyof Plan]++;
  return f;
};

function prochainAchat(etat: Etat, plan: Plan, fait: Fait): keyof Plan | null {
  if (etat.tour > DERNIER_ACHAT) return null;
  for (const a of ['kit', 'panneau', 'thermo', 'pilotage', 'batterie'] as const) {
    if (fait[a] >= plan[a] || (a === 'thermo' && aVecu(etat.foyer, 'thermo'))) continue;
    // On garde l'argent pour l'achat le plus utile : rien de plus petit en attendant.
    return peutAcheter(etat, a) ? a : null;
  }
  return null;
}

type Memo = Map<string, Reglage>;

/**
 * Finit une partie dans un monde imaginaire, avec des réglages gardés en mémoire ; rend le compte final.
 * Le pilotage y est joué par les meilleurs réglages pour la météo de ce monde : bien plus rapide que le vrai, presque pareil.
 */
export function imaginer(depart: Etat, plan: Plan, memo: Memo): number {
  let etat = depart;
  let pilote = depart.pilotage;
  const fait = faits(depart);
  if (pilote) etat = { ...etat, pilotage: false };
  while (etat.tour < NB_TOURS) {
    const evenement = optionParDefaut(etat);
    let achat = prochainAchat(etat, plan, fait);
    if (achat && achatRefuse(etat, { achats: [achat], evenement })) achat = null;
    if (achat) fait[achat]++;
    if (achat === 'pilotage') {
      etat = { ...etat, compte: etat.compte - offres(etat).find((o) => o.achat === 'pilotage')!.cout };
      pilote = true;
      achat = null;
    }
    const type = etat.evenement?.type ?? null;
    const saison = saisonDuTour(etat.tour);
    const meteo = pilote ? meteoDuTour(etat.graine, etat.tour, saison, type).reelle : etat.prevision.meteo;
    const cle = [saison, meteo, pilote, type, etat.puissance, etat.batterieNeuve, etat.voiture, etat.foyer, etat.interne.ombre, achat].join();
    let r = memo.get(cle);
    if (!r) memo.set(cle, r = meilleurReglage(etat, achat, evenement, pilote ? { [meteo]: 1 } : probabilitesMeteo(etat), false));
    etat = jouer(etat, { appareils: r.heures, batterie: r.batterie, achats: achat ? [achat] : [], evenement }, SANS_PHRASE).etat;
  }
  return etat.compte;
}

const moyenne = (mondes: readonly number[], f: (monde: number) => number): number => mondes.reduce((s, m) => s + f(m), 0) / mondes.length;

/** On améliore un achat après l'autre, tant que la moyenne monte. */
export function chercherPlan(foyer: FoyerId, memo: Memo): Plan {
  const notes = new Map<string, number>();
  const note = (p: Plan): number => {
    const cle = Object.values(p).join();
    let n = notes.get(cle);
    if (n === undefined) notes.set(cle, n = moyenne(MONDES, (m) => imaginer(nouvellePartie(m, foyer), p, memo)));
    return n;
  };
  let plan: Plan = { kit: 1, panneau: 1, batterie: 0, pilotage: 0, thermo: 0 };
  let mieux = note(plan);
  const essayer = (change: Partial<Plan>): boolean => {
    const p = { ...plan, ...change };
    if (Math.min(p.panneau, p.batterie) < 0) return false;
    const v = note(p);
    if (v <= mieux) return false;
    mieux = v; plan = p;
    return true;
  };
  for (let monte = true; monte;) {
    const { panneau: p, batterie: b } = plan;
    monte = [
      essayer({ panneau: p + 1 }), essayer({ panneau: p - 1 }),
      // Une batterie ne vaut qu'avec assez de panneaux : on les essaie aussi ensemble.
      essayer({ batterie: b + 1 }), essayer({ panneau: p + 1, batterie: b + 1 }), essayer({ panneau: p - 1, batterie: b + 1 }),
      essayer({ batterie: b - 1 }), essayer({ pilotage: 1 - plan.pilotage }), essayer({ kit: 1 - plan.kit }), essayer({ thermo: 1 - plan.thermo }),
    ].some(Boolean);
  }
  return plan;
}

// Dans une famille, toutes les parties commencent pareil : le plan ne dépend pas de la graine, on ne le cherche qu'une fois.
const prepares = new Map<FoyerId, { plan: Plan; memo: Memo }>();
function preparer(foyer: FoyerId): { plan: Plan; memo: Memo } {
  let p = prepares.get(foyer);
  if (!p) {
    const memo: Memo = new Map();
    prepares.set(foyer, p = { plan: chercherPlan(foyer, memo), memo });
  }
  // Copie : le résultat d'une graine ne doit pas dépendre des parties calculées avant elle.
  return { plan: p.plan, memo: new Map(p.memo) };
}
/** Le meilleur plan d'achats de cette famille. */
export const planDuFoyer = (foyer: FoyerId): Plan => preparer(foyer).plan;

/** Événement : on compare les options en finissant la partie dans des mondes imaginaires. */
function meilleureOption(etat: Etat, plan: Plan, achat: Achat | null, poids: Poids, memo: Memo): string | null {
  if (!etat.evenement) return null;
  let mieux = -Infinity;
  let id = optionParDefaut(etat);
  for (const o of etat.evenement.options) {
    if (o.refus) continue;
    const r = meilleurReglage(etat, achat, o.id, poids, false);
    const choix = assainir(etat, { appareils: r.heures, batterie: r.batterie, achats: achat ? [achat] : [], evenement: o.id });
    const v = moyenne(MONDES, (m) => imaginer(jouer({ ...etat, graine: m }, choix, SANS_PHRASE).etat, plan, memo));
    if (v > mieux) { mieux = v; id = o.id; }
  }
  return id;
}

export function bonneStrategie(graine: number, foyer: FoyerId = 'martin'): { comptes: number[]; choix: Choix[] } {
  const { plan, memo } = preparer(foyer);
  let etat = nouvellePartie(graine, foyer);
  const comptes = [etat.compte];
  const choix: Choix[] = [];
  while (etat.tour < NB_TOURS) {
    const achat = prochainAchat(etat, plan, faits(etat));
    const poids = probabilitesMeteo(etat);
    const evenement = meilleureOption(etat, plan, achat, poids, memo);
    const r = meilleurReglage(etat, achat, evenement, poids);
    const c = assainir(etat, { appareils: r.heures, batterie: r.batterie, achats: achat ? [achat] : [], evenement });
    etat = jouer(etat, c, SANS_PHRASE).etat;
    comptes.push(etat.compte);
    choix.push(c);
  }
  return { comptes, choix };
}
