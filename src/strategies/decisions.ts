// Les 2 décisions qui ont le plus compté : on rejoue la partie en n'en changeant qu'une.
import {
  CONFORT_EVENEMENT, TOUR_INVESTIR, anneeDuTour, bruit, choixParDefaut, confort, direHeure, douchesDuJour, jouer, nouvellePartie, saisonDuTour,
} from '../moteur/index';
import type { Achat, Appareil, Bilan, Choix, Etat, FoyerId, Heure, ModeBatterie, Saison } from '../moteur/index';
import { apercu, heuresUtiles, type Apercu } from './apercu';
import { APPAREILS, MODES, assainir } from './partie';

/** impact : € gagnés (positif) ou perdus (négatif) à cause de cette décision, sur le résultat final. */
export interface DecisionCle { tour: number; genre: Genre; titre: string; texte: string; impact: number }
type Genre = 'achat' | 'reglage' | 'evenement';
interface Candidate extends DecisionCle { sujet: string }
/** En dessous, la seconde décision ne vaut pas le détour : on prend la plus forte, même si elle ressemble à la première. */
const IMPACT_PARLANT = 60;

const euros = (n: number): string => `${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0€`;
const SAISON: Record<Saison, string> = { ete: "l'été", hiver: "l'hiver" };
const APPAREIL: Record<Appareil, string> = { machine: 'ta machine', ballon: 'ton chauffe-eau', voiture: 'ta voiture' };
const VERBE: Record<Appareil, string> = { machine: 'Lancer', ballon: 'Lancer', voiture: 'Recharger' };
const MODE: Record<ModeBatterie, string> = {
  garder: 'stocker le soleil en trop',
  vendre: 'vendre le soleil en trop',
};
const NOM: Record<Achat, { titre: string; ton: string; plus: string }> = {
  kit: { titre: 'Ton petit kit', ton: 'Ce kit', plus: 'Avec un petit kit de plus' },
  panneau: { titre: 'Tes panneaux', ton: 'Ces 2 panneaux', plus: 'Avec 2 panneaux de plus' },
  batterie: { titre: 'Ta batterie', ton: 'Cette batterie', plus: 'Avec 2 kWh de batterie de plus' },
  pilotage: { titre: 'Le pilotage', ton: 'Ce pilotage', plus: 'Avec le pilotage automatique' },
  thermo: { titre: 'Ton chauffe-eau', ton: 'Ce chauffe-eau', plus: 'Avec un chauffe-eau thermodynamique' },
  visite: { titre: "La visite d'entretien", ton: 'Cette visite', plus: "Avec une visite d'entretien" },
  onduleur: { titre: "L'onduleur neuf", ton: 'Cet onduleur', plus: 'Avec un onduleur neuf' },
  'batterie-neuve': { titre: 'Ta batterie neuve', ton: 'Cette batterie', plus: 'Avec une batterie neuve' },
  'panneaux-neufs': { titre: 'Tes panneaux neufs', ton: 'Ces panneaux neufs', plus: 'Avec des panneaux neufs' },
};
const FEMININ: readonly Achat[] = ['batterie', 'batterie-neuve', 'visite'];
const pluriel = (a: Achat): boolean => a === 'panneau' || a === 'panneaux-neufs';
const liste = (noms: string[]): string => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`);

/** Ce que cette heure coûte aux gens, ou null : « Lili dort mal », « Nora a l'eau tiède ». */
export function prixHumain(foyer: FoyerId, a: Appareil, saison: Saison, h: Heure): string | null {
  if (a === 'machine') {
    const reveilles = [...new Set(bruit(foyer, h).map((b) => b.qui))];
    return reveilles.length ? `le bruit réveille ${liste(reveilles)}` : null;
  }
  if (a !== 'ballon') return null;
  const douches = douchesDuJour(foyer, saison, h);
  const pire = douches.some((d) => d.eau === 'froide') ? 'froide' : 'tiede';
  const qui = [...new Set(douches.filter((d) => d.eau === pire).map((d) => d.qui))];
  return qui.length ? `l'eau est ${pire === 'froide' ? 'froide' : 'tiède'} pour ${liste(qui)}` : null;
}

const avec = (choix: Choix[], tour: number, change: Partial<Choix>): Choix[] =>
  choix.map((c, i) => (i === tour ? { ...c, ...change } : c));

function plusFrequent<T>(liste: T[]): T | undefined {
  const compte = new Map<T, number>();
  for (const x of liste) compte.set(x, (compte.get(x) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Toutes les décisions qui ont changé quelque chose, et celles qu'on ne cite que faute de mieux. */
export function peserDecisions(historique: Bilan[], graine: number, foyer: FoyerId = 'martin'): { candidates: Candidate[]; reserve: Candidate[] } {
  const choix = historique.map((b) => b.choix);
  /** L'état avant chaque tour : une partie changée au tour t se rejoue à partir de là. */
  const etats: Etat[] = [nouvellePartie(graine, foyer)];
  for (const c of choix) etats.push(jouer(etats.at(-1)!, assainir(etats.at(-1)!, c), { phrase: false }).etat);

  /**
   * Compte final si la partie avait été jouée avec ces choix, ou null si un des achats voulus devient impossible.
   * `horsRemplacement` : sans compter le remplacement d'une vieille batterie. Un achat en change la date ou
   * l'arrivée, mais c'est une autre décision du joueur, jugée à part.
   */
  /** Un événement qui tombe à une autre date reçoit la réponse déjà donnée au même : on ne juge qu'une décision à la fois. */
  const reponses = new Map<string, string>();
  choix.forEach((c, i) => { const e = etats[i]!.evenement; if (e && c.evenement) reponses.set(e.cle, c.evenement); });
  const repondre = (e: Etat, c: Choix): Choix => {
    if (!e.evenement || e.evenement.options.some((o) => o.id === c.evenement)) return c;
    const dite = reponses.get(e.evenement.cle);
    return { ...c, evenement: e.evenement.options.some((o) => o.id === dite) ? dite! : choixParDefaut(e).evenement };
  };
  const rejouer = (voulus: Choix[], horsRemplacement = false): number | null => {
    let debut = voulus.findIndex((c, i) => c !== choix[i]);
    if (debut < 0) debut = voulus.length;
    let etat = etats[debut]!;
    let remplacement = 0;
    const compter = (e: Etat, c: Choix): void => {
      if (c.evenement === 'batterie-remplacer') remplacement += e.evenement?.options.find((o) => o.id === c.evenement)?.cout ?? 0;
    };
    if (horsRemplacement) for (let i = 0; i < debut; i++) compter(etats[i]!, choix[i]!);
    for (const voulu of voulus.slice(debut)) {
      const c = assainir(etat, repondre(etat, voulu));
      if (c.achats.length !== voulu.achats.length) return null;
      if (horsRemplacement) compter(etat, c);
      etat = jouer(etat, c, { phrase: false }).etat;
    }
    return etat.compte + remplacement;
  };

  const reel = etats.at(-1)!.compte;
  const reelAchats = rejouer(choix, true)!;
  const candidates: Candidate[] = [];
  /** Achats bien évités : seulement s'il n'y a rien de plus parlant. */
  const reserve: Candidate[] = [];
  const quand = (t: number): string => `année ${anneeDuTour(t)}`;

  // 1. Chaque sorte d'achat, à chaque date : sans elle, ou plus tôt.
  choix.forEach((c, tour) => {
    for (const achat of new Set(c.achats)) {
      const n = c.achats.filter((a) => a === achat).length;
      const reste = c.achats.filter((a) => a !== achat);
      const nom = NOM[achat];
      const sans = rejouer(avec(choix, tour, { achats: reste }), true);
      if (sans === null) continue;
      const impact = reelAchats - sans;
      const s = pluriel(achat), e = FEMININ.includes(achat) ? 'e' : '';
      const ton = n === 1 ? nom.ton : achat === 'panneau' ? `Ces ${2 * n} panneaux` : nom.ton;
      candidates.push({
        sujet: achat, genre: 'achat', tour, impact, titre: `${nom.titre}, ${quand(tour)}`,
        texte: impact >= 0
          ? `${ton} ${s ? 'ont' : 'a'} remboursé ${s ? 'leur' : 'son'} prix et t'${s ? 'ont' : 'a'} rapporté ${euros(impact)} de plus.`
          : `${ton} ne ${s ? 'se sont pas remboursés' : `s'est pas remboursé${e}`} : sans, tu finirais ${euros(impact)} plus haut.`,
      });
      if (impact < 0) continue;
      for (let t = TOUR_INVESTIR; t < tour; t++) {
        const tot = rejouer(avec(avec(choix, tour, { achats: reste }), t, { achats: [...choix[t]!.achats, ...Array<Achat>(n).fill(achat)] }), true);
        if (tot === null) continue; // pas encore assez de marge avec la banque
        if (tot > reelAchats) {
          candidates.push({
            sujet: achat, genre: 'achat', tour, impact: reelAchats - tot, titre: `${nom.titre}, ${quand(tour)}`,
            texte: `Bon achat, mais tardif : dès l'année ${anneeDuTour(t)}, tu finirais ${euros(tot - reelAchats)} plus haut.`,
          });
        }
        break;
      }
    }
  });

  // 2. L'achat qui a manqué, au premier moment possible.
  for (const achat of ['kit', 'panneau', 'batterie', 'pilotage', 'thermo'] as const) {
    if ((achat === 'pilotage' || achat === 'thermo') && choix.some((c) => c.achats.includes(achat))) continue;
    for (let t = TOUR_INVESTIR; t < choix.length; t++) {
      const fin = rejouer(avec(choix, t, { achats: [...choix[t]!.achats, achat] }), true);
      if (fin === null) continue;
      if (fin > reelAchats) {
        candidates.push({
          sujet: achat, genre: 'achat', tour: t, impact: reelAchats - fin, titre: "L'achat qui a manqué",
          texte: `${NOM[achat].plus} dès l'année ${anneeDuTour(t)}, tu finirais ${euros(fin - reelAchats)} plus haut.`,
        });
      } else {
        reserve.push({
          sujet: achat, genre: 'achat', tour: t, impact: reelAchats - fin, titre: "L'achat bien évité",
          texte: `${NOM[achat].plus} dès l'année ${anneeDuTour(t)}, tu finirais ${euros(reelAchats - fin)} plus bas.`,
        });
      }
      break;
    }
  }

  // 3. L'habitude de chaque saison : heures des appareils et batterie. Avec le pilotage, le joueur ne choisit plus les heures.
  const pilote = etats.findIndex((e) => e.pilotage);
  const libres = choix.map((_, i) => i).filter((i) => pilote < 0 || i < pilote - 1);
  const vues = new Map<number, Apercu>();
  const vue = (i: number): Apercu => {
    let v = vues.get(i);
    if (!v) vues.set(i, v = apercu(etats[i]!, choix[i]!.achats, choix[i]!.evenement, { [historique[i]!.meteo]: 1 }));
    return v;
  };
  const depart = choixParDefaut(etats[0]!).appareils;
  for (const saison of ['ete', 'hiver'] as const) {
    for (const a of APPAREILS) {
      let tours = libres.filter((i) => saisonDuTour(i) === saison && (a !== 'voiture' || etats[i]!.voiture));
      const actuel = plusFrequent(tours.map((i) => choix[i]!.appareils[a]));
      if (actuel === undefined) continue;
      // Une vraie habitude, ou des heures dispersées ?
      const memes = tours.filter((i) => choix[i]!.appareils[a] === actuel);
      const fixe = memes.length >= tours.length / 2;
      if (fixe) tours = memes;
      const tour = memes[0]!;
      // La famille a pu changer en route : on juge avec celle du milieu de cette habitude.
      const moment = historique[tours[tours.length >> 1]!]!.foyer;
      const poser = (h: Heure): Choix[] => choix.map((c, i) => (tours.includes(i) ? { ...c, appareils: { ...c.appareils, [a]: h } } : c));
      const estime = (h: Heure): number => tours.reduce((s, i) => s + vue(i).gain({ ...choix[i]!.appareils, [a]: h }, choix[i]!.batterie), 0);
      const titre = `${APPAREIL[a][0]!.toUpperCase()}${APPAREIL[a].slice(1)}, ${SAISON[saison]}`;
      const action = `${VERBE[a]} ${APPAREIL[a]}`;
      const mais = (h: Heure): string => { const p = prixHumain(moment, a, saison, h); return p ? ` Mais ${p}.` : ''; };

      const autre = heuresUtiles(moment, a, saison).map((h) => ({ h, e: estime(h) })).reduce((x, y) => (y.e > x.e ? y : x)).h;
      const mieux = autre === actuel && fixe ? null : rejouer(poser(autre));
      if (mieux !== null && mieux > reel) {
        candidates.push({
          sujet: a, genre: 'reglage', tour, impact: reel - mieux, titre,
          texte: (fixe
            ? `${action} à ${direHeure(autre)} plutôt qu'à ${direHeure(actuel)} t'aurait rapporté ${euros(mieux - reel)} de plus.`
            : `${action} toujours à ${direHeure(autre)} t'aurait rapporté ${euros(mieux - reel)} de plus.`)
            + (confort(moment, a, saison, autre) < confort(moment, a, saison, actuel) || !fixe ? mais(autre) : ''),
        });
      }
      // Bonne habitude : on la compare aux heures d'avant le jeu. Ne pas y toucher n'est pas une décision.
      if (!fixe || actuel === depart[a]) continue;
      const avant = rejouer(poser(depart[a]));
      if (avant !== null && avant < reel) {
        candidates.push({
          sujet: a, genre: 'reglage', tour, impact: reel - avant, titre,
          texte: `${action} à ${direHeure(actuel)} plutôt qu'à ${direHeure(depart[a])} t'a rapporté ${euros(reel - avant)}.${mais(actuel)}`,
        });
      }
    }

    const tours = choix.map((_, i) => i).filter((i) => saisonDuTour(i) === saison);
    const mode = plusFrequent(tours.map((i) => choix[i]!.batterie));
    const autre = MODES.find((m) => m !== mode)!;
    if (mode === undefined) continue;
    const fin = rejouer(choix.map((c, i) => (tours.includes(i) && c.batterie === mode ? { ...c, batterie: autre } : c)));
    // Stocker est le réglage de départ : le garder n'est pas une décision, sauf si c'était une erreur.
    if (fin === null || (mode === 'garder' && fin <= reel)) continue;
    const maj = (t: string): string => `${t[0]!.toUpperCase()}${t.slice(1)}`;
    candidates.push({
      sujet: 'mode-batterie', genre: 'reglage', tour: tours.find((i) => choix[i]!.batterie === mode)!, impact: reel - fin, titre: `Ta batterie, ${SAISON[saison]}`,
      texte: reel >= fin
        ? `${maj(MODE[mode])} t'a rapporté ${euros(reel - fin)}, par rapport à ${MODE[autre]}.`
        : `${maj(MODE[autre])} t'aurait rapporté ${euros(fin - reel)} de plus.`,
    });
  }

  // 4. Les réponses aux événements.
  for (const [tour, c] of choix.entries()) {
    const ev = etats[tour]!.evenement;
    if (ev && c.evenement) {
      const pris = ev.options.find((o) => o.id === c.evenement);
      let mieux: { id: string; titre: string; fin: number; impact: number } | null = null;
      for (const o of ev.options) {
        if (o.id === c.evenement || o.refus) continue;
        // Un remplacement payé plus tard se juge à ce moment-là, pas ici.
        const hors = o.id !== 'batterie-remplacer' && c.evenement !== 'batterie-remplacer';
        const fin = rejouer(avec(choix, tour, { evenement: o.id }), hors);
        if (fin !== null && (!mieux || fin > mieux.fin)) mieux = { id: o.id, titre: o.titre, fin, impact: (hors ? reelAchats : reel) - fin };
      }
      if (pris && mieux) {
        const { impact } = mieux;
        const dur = (CONFORT_EVENEMENT[mieux.id] ?? 0) < (CONFORT_EVENEMENT[c.evenement] ?? 0) - 4 ? ' Mais la famille aurait eu moins de confort.' : '';
        // Refuser le vendeur à la porte va de soi : ce n'est une vraie décision que si on a signé.
        (ev.cle === 'demarcheur' && impact > 0 ? reserve : candidates).push({
          sujet: `evenement-${ev.cle}`, genre: 'evenement', tour, impact, titre: `${ev.titre}, ${quand(tour)}`,
          texte: impact >= 0
            ? `« ${pris.titre} » t'a rapporté ${euros(impact)} de plus que « ${mieux.titre} ».`
            : `« ${mieux.titre} » t'aurait laissé ${euros(impact)} de plus que « ${pris.titre} ».${dur}`,
        });
      }
    }
  }

  return { candidates, reserve };
}

export function decisionsCles(historique: Bilan[], graine: number, foyer: FoyerId = 'martin'): DecisionCle[] {
  const { candidates, reserve } = peserDecisions(historique, graine, foyer);
  // La plus forte, puis la plus forte d'un autre genre (achat, réglage, événement) si elle compte, sinon d'un autre sujet.
  const parPoids = (a: Candidate, b: Candidate) => Math.abs(b.impact) - Math.abs(a.impact);
  candidates.sort(parPoids);
  if (new Set(candidates.map((c) => c.sujet)).size < 2) candidates.push(...reserve.sort(parPoids));
  const premiere = candidates[0];
  if (!premiere) return [];
  const seconde = candidates.find((c) => c.genre !== premiere.genre && Math.abs(c.impact) >= IMPACT_PARLANT)
    ?? candidates.find((c) => c.sujet !== premiere.sujet) ?? candidates[1];
  return [premiere, ...(seconde ? [seconde] : [])].map(({ tour, genre, titre, texte, impact }) => ({ tour, genre, titre, texte, impact: Math.round(impact) }));
}
