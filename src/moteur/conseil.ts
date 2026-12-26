// « Le point » : où va-t-on à ce rythme, et où part l'argent ? Rien ne regarde l'avenir de la partie.
import { offres } from './achats';
import { confort, empechement, humeur, penible } from './famille';
import { ageFragile } from '../evenements/index';
import { NB_TOURS, saisonDuTour } from './partie';
import { coutsAppareil, rentabilite } from './rentabilite';
import type { Achat, Appareil, Choix, Etat, Heure, Saison } from './types';

/** Une meilleure heure, pour une des deux saisons. Jamais pire pour la famille. */
export interface Correction { tour: number; saison: Saison; appareil: Appareil; de: Heure; a: Heure; euros: number; /** la famille dormira ou se douchera mieux */ repos: boolean }
export interface Point {
  /** € gagnés sur la dernière année, hors achats */
  parAn: number;
  /** année du passage au vert à ce rythme ; null : pas avant la fin ; 0 : déjà dans le vert */
  vert: number | null;
  /** € à la fin si rien ne change */
  fin: number;
  corrections: Correction[];
  /** l'achat qui rapporterait le plus d'ici la fin, s'il en existe un qui se rembourse à temps */
  achat: { achat: Achat; titre: string; cout: number; parAn: number; ans: number } | null;
  /** la banque refuse au moins un des achats possibles */
  tropDeDettes: boolean;
  onduleurFragile: boolean;
}
const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];
const CANDIDATS: readonly Achat[] = ['kit', 'panneau', 'batterie', 'thermo', 'pilotage'];
/** En dessous, on ne dérange pas le joueur. */
const MINIMUM = 10;

/** `prochain` : les réglages de la saison d'après, tels que le jeu les reprendra. `deplus` : € par an déjà regagnés en corrigeant des heures. */
export function faireLePoint(etat: Etat, choix: Choix, prochain: Choix, deplus = 0): Point {
  const derniers = etat.historique.slice(-2);
  const parAn = derniers.reduce((s, b) => s + b.gain, 0) * (2 / Math.max(1, derniers.length)) + deplus;
  const reste = (NB_TOURS - etat.tour) / 2;
  const fin = etat.compte + parAn * reste;
  const annees = parAn > 0 ? -etat.compte / parAn : Infinity;
  const vert = etat.compte >= 0 ? 0 : annees <= reste ? Math.min(20, Math.floor(etat.tour / 2 + annees) + 1) : null;

  const corrections: Correction[] = [];
  if (!etat.pilotage) {
    for (const [i, c] of [choix, prochain].entries()) {
      const tour = etat.tour + i;
      if (tour >= NB_TOURS) continue;
      const saison = saisonDuTour(tour);
      const vu: Etat = { ...etat, tour, evenement: null, prevision: { meteo: 'nuages', confiance: 1 } };
      for (const a of APPAREILS) {
        if (a === 'voiture' && !etat.voiture) continue;
        const de = c.appareils[a], couts = coutsAppareil(vu, c.appareils, a, c.batterie);
        const mal = penible(etat.foyer, a, saison, de);
        const bien = (h: Heure): boolean => !empechement(vu, a, saison, h) && confort(etat.foyer, a, saison, h) >= (mal ? 0 : confort(etat.foyer, a, saison, de));
        let h: Heure | null = null;
        for (let k = 0; k < 48; k++) if (bien(k / 2) && (h === null || couts[k]! < couts[h * 2]! - 1e-6)) h = k / 2;
        if (h === null || h === de) continue;
        const euros = couts[de * 2]! - couts[h * 2]!;
        // un sommeil gâché ou une douche froide se corrige même si c'est un peu plus cher ; bien plus cher, seulement si la famille craque
        const craque = humeur(etat.moral) === 'fatigue' || humeur(etat.moral) === 'bout';
        if (euros >= MINIMUM || (mal && (craque || euros > -2 * MINIMUM))) corrections.push({ tour, saison, appareil: a, de, a: h, euros, repos: mal });
      }
    }
    corrections.sort((x, y) => y.euros - x.euros);
  }

  let achat: Point['achat'] = null, mieux = 0, tropDeDettes = false;
  for (const o of offres(etat)) {
    if (!CANDIDATS.includes(o.achat)) continue;
    if (!o.possible) { tropDeDettes ||= /dettes/.test(o.raison ?? ''); continue; }
    const r = rentabilite({ ...etat, evenement: null }, choix, o.achat);
    const net = r.parAn * reste - o.cout;
    if (r.ans !== null && r.ans <= reste && net > mieux) { mieux = net; achat = { achat: o.achat, titre: o.titre, cout: o.cout, parAn: r.parAn, ans: r.ans }; }
  }
  return { parAn, vert, fin, corrections, achat, tropDeDettes, onduleurFragile: etat.tour - etat.onduleurPose >= ageFragile(etat) - 2 };
}
