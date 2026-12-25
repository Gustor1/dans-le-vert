// La « bonne stratégie » de l'écran de fin. Elle ne triche pas : elle ne voit que la prévision du tour,
// et prépare ses achats sur d'autres années possibles, jamais sur la météo de la partie en cours.
import { humeur, jouer, nouvellePartie, refuse, saisonDuTour, NB_TOURS } from '../moteur/index';
import type { Achat, Bilan, Choix, Etat, Meteo, TypeEvenement } from '../moteur/index';
import { meteoDuTour, probabilites as probabilitesDuTour } from '../moteur/alea';
import { APPAREILS, CRENEAUX, MODES, assainir, derouler, optionParDefaut, peutAcheter } from './partie';
import type { Politique } from './partie';
import { reglageAttentif } from './politiques';

const SANS_PHRASE = { phrase: false };
const METEOS: readonly Meteo[] = ['soleil', 'nuages', 'gris'];
/** Mondes imaginaires servant à comparer des plans. Loin des graines tirées pour les joueurs. */
const MONDES = [900001, 900002, 900003, 900004];

const interet = (b: Bilan): number => b.gain + VALEUR_MORAL * Math.min(b.moralApres, MORAL_UTILE);

const graines = new Map<string, number>();
/** Une graine imaginaire dont la météo réelle, à ce tour, est celle voulue. */
function graineAvecMeteo(tour: number, voulue: Meteo, evenement: TypeEvenement | null): number {
  const cle = `${tour}${voulue}${evenement}`;
  let g = graines.get(cle);
  if (g === undefined) {
    g = 500000;
    while (meteoDuTour(g, tour, saisonDuTour(tour), evenement).reelle !== voulue) g++;
    graines.set(cle, g);
  }
  return g;
}

/** Probabilité de chaque météo quand on ne connaît que la prévision et sa confiance. */
export function probabilitesMeteo(etat: Etat): Record<Meteo, number> {
  const p = probabilitesDuTour(saisonDuTour(etat.tour), etat.evenement?.type ?? null);
  const { meteo, confiance } = etat.prevision;
  const reste = 1 - p[meteo];
  const r = {} as Record<Meteo, number>;
  for (const m of METEOS) r[m] = m === meteo ? confiance : ((1 - confiance) * p[m]) / reste;
  return r;
}

/** Ce que vaut un point de moral, en euros : une famille fatiguée consomme plus aux tours suivants. Réglé en simulant. */
const VALEUR_MORAL = 1.5;
const MORAL_UTILE = 85;

/** Intérêt attendu du tour, en ne connaissant que la prévision : le gain, plus ce que le moral vaudra ensuite. */
export function gainAttendu(etat: Etat, choix: Choix): number {
  const p = probabilitesMeteo(etat);
  const evenement = etat.evenement?.type ?? null;
  return METEOS.reduce((s, m) => (p[m] <= 0 ? s
    : s + p[m] * interet(jouer({ ...etat, graine: graineAvecMeteo(etat.tour, m, evenement) }, choix, SANS_PHRASE).bilan)), 0);
}

/** Meilleur réglage attendu, trouvé en changeant un choix à la fois. `rapide` : midi ou soir seulement, batterie gardée. */
export function meilleurReglage(etat: Etat, rapide = false): Choix {
  let choix = assainir(etat, reglageAttentif(etat));
  let mieux = gainAttendu(etat, choix);
  const empreinte = (c: Choix) => APPAREILS.map((a) => c.appareils[a]).join() + c.batterie;
  const vus = new Set([empreinte(choix)]);
  for (let passe = 0; passe < 3; passe++) {
    const avant = mieux;
    const essayer = (c: Choix) => {
      if (vus.has(empreinte(c))) return;
      vus.add(empreinte(c));
      const g = gainAttendu(etat, c);
      if (g > mieux + 1e-9) { mieux = g; choix = c; }
    };
    for (const a of APPAREILS) {
      if (a === 'voiture' && !etat.voiture) continue;
      if (etat.pilotage) continue;
      for (const x of rapide ? (['midi', 'soir'] as const) : CRENEAUX) if (x !== choix.appareils[a] && !refuse(etat.moral, a, saisonDuTour(etat.tour), x)) essayer({ ...choix, appareils: { ...choix.appareils, [a]: x } });
    }
    if (!rapide) for (const m of MODES) if (m !== choix.batterie) essayer({ ...choix, batterie: m });
    if (mieux === avant) break;
  }
  return choix;
}

/** Nombre d'achats de chaque sorte. Les panneaux d'abord, au plus tôt . */
interface Plan { panneau: number; batterie: number; pilotage: number }
/** La batterie attend l'année 7 : la voiture est là, et la marge de dette sert d'abord aux panneaux. */
const DEBUT_BATTERIE = 12;
/** Plus rien après l'année 12 : trop tard pour rembourser. */
const DERNIER_ACHAT = 23;
type Fait = Record<Achat, number>;

function prochainAchat(etat: Etat, plan: Plan): Achat | null {
  if (etat.tour > DERNIER_ACHAT) return null;
  const fait: Fait = {
    panneau: etat.historique.filter((b) => b.choix.achat === 'panneau').length,
    batterie: etat.historique.filter((b) => b.choix.achat === 'batterie').length,
    pilotage: etat.pilotage ? 1 : 0,
  };
  // On n'attend pas l'argent d'un panneau pour acheter plus petit : l'ordre compte, le solaire d'abord.
  for (const a of ['panneau', 'pilotage', 'batterie'] as const) {
    if (a === 'batterie' && etat.tour < DEBUT_BATTERIE) return null;
    if (fait[a] < plan[a]) return peutAcheter(etat, a) ? a : null;
  }
  return null;
}

function politiqueRapide(plan: Plan, memo: Map<string, Choix>): Politique {
  return (e) => {
    const cle = [saisonDuTour(e.tour), e.prevision.meteo, e.evenement?.type, e.puissance, e.batterieNeuve, e.voiture, e.pilotage, humeur(e.moral), Math.round(e.moral / 15)].join();
    let c = memo.get(cle);
    if (!c) { c = meilleurReglage(e, true); memo.set(cle, c); }
    return { ...c, evenement: optionParDefaut(e), achat: prochainAchat(e, plan) };
  };
}

function finMoyenne(depart: (monde: number) => Etat, politique: Politique, mondes: readonly number[]): number {
  return mondes.reduce((s, m) => s + derouler(depart(m), politique).etat.compte, 0) / mondes.length;
}

/** On améliore un achat après l'autre : panneaux, batterie, sa date, puis pilotage, tant que la moyenne monte. */
function chercherPlan(memo: Map<string, Choix>): Plan {
  const note = (p: Plan): number => finMoyenne(nouvellePartie, politiqueRapide(p, memo), MONDES);
  let plan: Plan = { panneau: 2, batterie: 0, pilotage: 0 };
  let mieux = note(plan);
  const essayer = (p: Plan): boolean => {
    const v = note(p);
    if (v <= mieux) return false;
    mieux = v; plan = p;
    return true;
  };
  // Une batterie ne vaut qu'avec assez de panneaux : on les essaie ensemble.
  const plus = (p: number, b: number) => essayer({ ...plan, panneau: plan.panneau + p, batterie: plan.batterie + b });
  while (plus(1, 0) || plus(1, 1) || plus(0, 1));
  if (plan.batterie === 0 && plan.panneau === 2) while (plan.panneau > 0 && plus(-1, 0));
  // Le pilotage ne vaut que ce qu'un joueur soigneux perd sans lui : ici il faut les réglages fins, pas les rapides.
  const fin = (p: Plan): number => finMoyenne(nouvellePartie, (e) => ({ ...meilleurReglage(e), achat: prochainAchat(e, p) }), MONDES.slice(0, 2));
  const avecPilotage = { ...plan, pilotage: 1 };
  return fin(avecPilotage) > fin(plan) ? avecPilotage : plan;
}

// Toutes les parties commencent pareil : le plan ne dépend pas de la graine, on ne le cherche qu'une fois.
let prepare: { plan: Plan; memo: Map<string, Choix> } | null = null;
function preparer(): { plan: Plan; memo: Map<string, Choix> } {
  if (!prepare) {
    const memo = new Map<string, Choix>();
    prepare = { plan: chercherPlan(memo), memo };
  }
  // Copie : le résultat d'une graine ne doit pas dépendre des parties calculées avant elle.
  return { plan: prepare.plan, memo: new Map(prepare.memo) };
}

/** Événement : on compare les options en finissant la partie dans des mondes imaginaires. */
function meilleureOption(etat: Etat, base: Choix, politique: Politique): string | null {
  if (!etat.evenement) return null;
  let mieux = -Infinity;
  let id = base.evenement;
  for (const o of etat.evenement.options) {
    const v = finMoyenne((m) => jouer({ ...etat, graine: m }, assainir(etat, { ...base, evenement: o.id }), SANS_PHRASE).etat, politique, MONDES.slice(0, 3));
    if (v > mieux) { mieux = v; id = o.id; }
  }
  return id;
}

export function bonneStrategie(graine: number): { comptes: number[]; choix: Choix[] } {
  const { plan, memo } = preparer();
  const rapide = politiqueRapide(plan, memo);
  let etat = nouvellePartie(graine);
  const comptes = [etat.compte];
  const choix: Choix[] = [];
  while (etat.tour < NB_TOURS) {
    const base: Choix = { ...meilleurReglage(etat), achat: prochainAchat(etat, plan) };
    const c = assainir(etat, { ...base, evenement: meilleureOption(etat, base, rapide) });
    etat = jouer(etat, c, SANS_PHRASE).etat;
    comptes.push(etat.compte);
    choix.push(c);
  }
  return { comptes, choix };
}
