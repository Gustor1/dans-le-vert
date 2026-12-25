// Les 2 décisions qui ont le plus compté : on rejoue la partie en n'en changeant qu'une.
import { anneeDuTour, jouer, nouvellePartie, saisonDuTour } from '../moteur/index';
import type { Achat, Appareil, Bilan, Choix, Creneau, ModeBatterie, Saison } from '../moteur/index';
import { APPAREILS, CRENEAUX, MODES, assainir } from './partie';

/** impact : € gagnés (positif) ou perdus (négatif) à cause de cette décision, sur le résultat final. */
export interface DecisionCle { tour: number; titre: string; texte: string; impact: number }
interface Candidate extends DecisionCle { sujet: string }

const euros = (n: number): string => `${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0€`;
const SAISON: Record<Saison, string> = { ete: "l'été", hiver: "l'hiver" };
const QUAND: Record<Creneau, string> = { matin: 'le matin', midi: 'à midi', soir: 'tard le soir' };
const APPAREIL: Record<Appareil, string> = { machine: 'ta machine', ballon: 'ton chauffe-eau', voiture: 'ta voiture' };
const VERBE: Record<Appareil, string> = { machine: 'Lancer', ballon: 'Lancer', voiture: 'Recharger' };
const MODE: Record<ModeBatterie, string> = {
  garder: 'garder la batterie pour les heures chères',
  utiliser: "utiliser la batterie tout de suite",
  vendre: 'vendre le surplus sans charger la batterie',
};
const NOM: Record<Achat, { titre: string; ton: string; plus: string }> = {
  panneau: { titre: 'Tes panneaux', ton: 'Ces 2 panneaux', plus: 'Avec 2 panneaux de plus' },
  batterie: { titre: 'Ta batterie', ton: 'Cette batterie', plus: 'Avec 2 kWh de batterie de plus' },
  pilotage: { titre: 'Le pilotage', ton: 'Ce pilotage', plus: 'Avec le pilotage automatique' },
};
const que = (suite: string): string => (/^[aàeéiou]/.test(suite) ? `qu'${suite}` : `que ${suite}`);
const pluriel = (a: Achat): boolean => a === 'panneau';

/**
 * Compte final si la partie avait été jouée avec ces choix, ou null si un des achats voulus devient impossible.
 * `horsRemplacement` : sans compter le remplacement d'une vieille batterie. Un achat en change la date ou
 * l'arrivée, mais c'est une autre décision du joueur, jugée à part.
 */
function rejouer(graine: number, choix: Choix[], horsRemplacement = false): number | null {
  let etat = nouvellePartie(graine);
  let remplacement = 0;
  for (const voulu of choix) {
    const c = assainir(etat, voulu);
    if (c.achat !== voulu.achat) return null;
    if (horsRemplacement && c.evenement === 'batterie-remplacer') {
      remplacement += etat.evenement?.options.find((o) => o.id === c.evenement)?.cout ?? 0;
    }
    etat = jouer(etat, c, { phrase: false }).etat;
  }
  return etat.compte + remplacement;
}

const avec = (choix: Choix[], tour: number, change: Partial<Choix>): Choix[] =>
  choix.map((c, i) => (i === tour ? { ...c, ...change } : c));

function plusFrequent<T>(liste: T[]): T | undefined {
  const compte = new Map<T, number>();
  for (const x of liste) compte.set(x, (compte.get(x) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function decisionsCles(historique: Bilan[], graine: number): DecisionCle[] {
  const choix = historique.map((b) => b.choix);
  const reel = rejouer(graine, choix) ?? historique.at(-1)?.compteApres ?? 0;
  const reelAchats = rejouer(graine, choix, true) ?? reel;
  const candidates: Candidate[] = [];
  /** Achats bien évités : seulement s'il n'y a rien de plus parlant. */
  const reserve: Candidate[] = [];
  const quand = (t: number): string => `année ${anneeDuTour(t)}`;

  // 1. Chaque achat : sans lui, ou plus tôt.
  choix.forEach((c, tour) => {
    if (!c.achat) return;
    const nom = NOM[c.achat];
    // Le bilan note les créneaux du pilotage : sans lui, le joueur garde ses habitudes d'avant l'achat.
    const sansPilotage = (x: Choix, i: number): Choix => (i < tour ? x : {
      ...x, appareils: choix[i - 2 * Math.floor((i - tour) / 2) - 2]?.appareils ?? { machine: 'soir', ballon: 'soir', voiture: 'soir' },
    });
    const sans = rejouer(graine, avec(c.achat === 'pilotage' ? choix.map(sansPilotage) : choix, tour, { achat: null }), true);
    if (sans === null) return;
    const impact = reelAchats - sans;
    const s = pluriel(c.achat);
    candidates.push({
      sujet: c.achat, tour, impact, titre: `${nom.titre}, ${quand(tour)}`,
      texte: impact >= 0
        ? `${nom.ton} ${s ? 'ont' : 'a'} remboursé ${s ? 'leur' : 'son'} prix et t'${s ? 'ont' : 'a'} rapporté ${euros(impact)} de plus.`
        : `${nom.ton} ne ${s ? 'se sont pas remboursés' : "s'est pas remboursé"}${c.achat === 'batterie' ? 'e' : ''} : sans, tu finirais ${euros(impact)} plus haut.`,
    });
    const libre = choix.findIndex((x, i) => i < tour && !x.achat);
    if (libre < 0 || impact < 0) return;
    for (let t = libre; t < tour; t++) {
      if (choix[t]!.achat) continue;
      const tot = rejouer(graine, avec(avec(choix, tour, { achat: null }), t, { achat: c.achat }), true);
      if (tot === null) continue; // pas encore assez de marge avec la banque
      if (tot > reelAchats) {
        candidates.push({
          sujet: c.achat, tour, impact: reelAchats - tot, titre: `${nom.titre}, ${quand(tour)}`,
          texte: `Bon achat, mais tardif : dès l'année ${anneeDuTour(t)}, tu finirais ${euros(tot - reelAchats)} plus haut.`,
        });
      }
      break;
    }
  });

  // 2. L'achat qui a manqué, au premier moment possible.
  for (const achat of ['panneau', 'batterie', 'pilotage'] as const) {
    if (achat === 'pilotage' && choix.some((c) => c.achat === 'pilotage')) continue;
    for (let t = 0; t < choix.length; t++) {
      if (choix[t]!.achat) continue;
      const fin = rejouer(graine, avec(choix, t, { achat }), true);
      if (fin === null) continue;
      if (fin > reelAchats) {
        candidates.push({
          sujet: achat, tour: t, impact: reelAchats - fin, titre: "L'achat qui a manqué",
          texte: `${NOM[achat].plus} dès l'année ${anneeDuTour(t)}, tu finirais ${euros(fin - reelAchats)} plus haut.`,
        });
      } else {
        reserve.push({
          sujet: achat, tour: t, impact: reelAchats - fin, titre: "L'achat bien évité",
          texte: `${NOM[achat].plus} dès l'année ${anneeDuTour(t)}, tu finirais ${euros(reelAchats - fin)} plus bas.`,
        });
      }
      break;
    }
  }

  // 3. L'habitude de chaque saison : appareils et batterie.
  for (const saison of ['ete', 'hiver'] as const) {
    const tours = choix.map((_, i) => i).filter((i) => saisonDuTour(i) === saison);

    const habitude = <T extends string>(
      sujet: string, lire: (c: Choix) => T, ecrire: (c: Choix, x: T) => Choix,
      valeurs: readonly T[], defaut: T, actifs: number[],
      textes: (actuel: T, autre: T, ecart: number, bien: boolean) => { titre: string; texte: string },
    ) => {
      const actuel = plusFrequent(actifs.map((i) => lire(choix[i]!)));
      if (actuel === undefined) return;
      const tour = actifs.find((i) => lire(choix[i]!) === actuel)!;
      const ajouter = (autre: T, garder: (impact: number) => boolean) => {
        const change = choix.map((c, i) => (saisonDuTour(i) === saison && lire(c) === actuel ? ecrire(c, autre) : c));
        const fin = rejouer(graine, change);
        if (fin === null || !garder(reel - fin)) return;
        candidates.push({ sujet, tour, impact: reel - fin, ...textes(actuel, autre, Math.abs(reel - fin), reel >= fin) });
      };
      for (const x of valeurs) if (x !== actuel) ajouter(x, (i) => i < 0);
      // Bon réglage : on le compare au réglage de départ. Ne pas y toucher n'est pas une décision.
      if (actuel !== defaut) ajouter(defaut, (i) => i >= 0);
    };

    for (const a of APPAREILS) {
      const actifs = a === 'voiture' ? tours.filter((i) => anneeDuTour(i) >= 6) : tours;
      habitude<Creneau>(a, (c) => c.appareils[a], (c, x) => ({ ...c, appareils: { ...c.appareils, [a]: x } }), CRENEAUX, 'soir', actifs,
        (actuel, autre, ecart, bien) => ({
          titre: `${APPAREIL[a][0]!.toUpperCase()}${APPAREIL[a].slice(1)}, ${SAISON[saison]}`,
          texte: bien
            ? `${VERBE[a]} ${APPAREIL[a]} ${QUAND[actuel]} plutôt ${que(QUAND[autre])} t'a rapporté ${euros(ecart)}.`
            : `${VERBE[a]} ${APPAREIL[a]} ${QUAND[autre]} plutôt ${que(QUAND[actuel])} t'aurait rapporté ${euros(ecart)} de plus.`,
        }));
    }
    habitude<ModeBatterie>('mode-batterie', (c) => c.batterie, (c, x) => ({ ...c, batterie: x }), MODES, 'garder', tours,
      (actuel, autre, ecart, bien) => ({
        titre: `Ta batterie, ${SAISON[saison]}`,
        texte: bien
          ? `${MODE[actuel][0]!.toUpperCase()}${MODE[actuel].slice(1)} t'a rapporté ${euros(ecart)}, par rapport à ${MODE[autre]}.`
          : `${MODE[autre][0]!.toUpperCase()}${MODE[autre].slice(1)} t'aurait rapporté ${euros(ecart)} de plus.`,
      }));
  }

  // 4. Les réponses aux événements.
  let etat = nouvellePartie(graine);
  for (const [tour, c] of choix.entries()) {
    const ev = etat.evenement;
    if (ev && c.evenement) {
      const pris = ev.options.find((o) => o.id === c.evenement);
      let mieux: { titre: string; fin: number; impact: number } | null = null;
      for (const o of ev.options) {
        if (o.id === c.evenement) continue;
        // Un remplacement payé plus tard se juge à ce moment-là, pas ici.
        const hors = o.id !== 'batterie-remplacer' && c.evenement !== 'batterie-remplacer';
        const fin = rejouer(graine, avec(choix, tour, { evenement: o.id }), hors);
        if (fin !== null && (!mieux || fin > mieux.fin)) mieux = { titre: o.titre, fin, impact: (hors ? reelAchats : reel) - fin };
      }
      if (pris && mieux) {
        const { impact } = mieux;
        candidates.push({
          sujet: `evenement-${ev.type}`, tour, impact, titre: `${ev.titre}, ${quand(tour)}`,
          texte: impact >= 0
            ? `« ${pris.titre} » t'a rapporté ${euros(impact)} de plus que « ${mieux.titre} ».`
            : `« ${mieux.titre} » t'aurait laissé ${euros(impact)} de plus que « ${pris.titre} ».`,
        });
      }
    }
    etat = jouer(etat, assainir(etat, c), { phrase: false }).etat;
  }

  // Les deux plus fortes, sur deux sujets différents si possible.
  const parPoids = (a: Candidate, b: Candidate) => Math.abs(b.impact) - Math.abs(a.impact);
  candidates.sort(parPoids);
  if (new Set(candidates.map((c) => c.sujet)).size < 2) candidates.push(...reserve.sort(parPoids));
  const premiere = candidates[0];
  if (!premiere) return [];
  const seconde = candidates.find((c) => c.sujet !== premiere.sujet) ?? candidates[1];
  return [premiere, ...(seconde ? [seconde] : [])].map(({ tour, titre, texte, impact }) => ({ tour, titre, texte, impact: Math.round(impact) }));
}
