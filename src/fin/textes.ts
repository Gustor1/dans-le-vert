import { ACHATS } from '../moteur';
import type { Achat, Etat } from '../moteur/types';

const ESP = '\u00a0';
const MOINS = '\u2212';

const nombre = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ESP);

/** Valeur entière affichée. Un compte négatif ne s'affiche jamais « 0 » : le signe et le texte resteraient contradictoires. */
export const entier = (x: number): number => (x < 0 ? Math.min(-1, Math.round(x)) : Math.round(x));

/** « +1 240 € » ou « −310 € », signe toujours présent. */
export function eurosSignes(x: number): string {
  const n = entier(x);
  return `${n < 0 ? MOINS : '+'}${nombre(Math.abs(n))}${ESP}€`;
}
export const euros = (x: number): string => `${nombre(Math.abs(Math.round(x)))}${ESP}€`;

export const NOMS_ACHATS: Record<Achat, [string, string]> = {
  kit: ['petit kit', 'petit kit'],
  panneau: ['panneaux', 'panneaux'],
  batterie: ['batterie', 'batterie'],
  pilotage: ['pilotage', 'pilotage'],
  thermo: ['chauffe-eau sobre', 'chauffe-eau sobre'],
  visite: ['visite d\'entretien', 'visites d\'entretien'],
  onduleur: ['onduleur neuf', 'onduleurs neufs'],
  'batterie-neuve': ['batterie remplacée', 'batteries remplacées'],
  'panneaux-neufs': ['panneaux remplacés', 'panneaux remplacés'],
};

export interface Resume {
  comptes: number[];          // du départ (indice 0) à la fin
  achats: { point: number; achat: Achat }[]; // point = indice dans comptes
  /** € sortis en réponses et en réparations, les saisons sans achat */
  imprevus: number;
  /** € sortis les saisons avec un achat */
  enAchats: number;
  final: number;
  bonneFinale: number;
  premiereAnnee: number | null;
  /** année à partir de laquelle le compte ne repasse plus dans le rouge */
  anneeDefinitive: number | null;
}

const anneeDuPoint = (p: number): number => Math.ceil(p / 2);

export function resumer(etat: Etat, bonne: number[]): Resume {
  const h = etat.historique;
  const comptes = h.length ? [h[0].compteAvant, ...h.map((b) => b.compteApres)] : [etat.compte];
  const final = comptes[comptes.length - 1];
  const premier = comptes.findIndex((c, i) => i > 0 && c >= 0);
  let dernierRouge = -1;
  comptes.forEach((c, i) => { if (c < 0) dernierRouge = i; });
  return {
    comptes,
    achats: h.flatMap((b, i) => b.choix.achats.map((achat) => ({ point: i + 1, achat }))),
    imprevus: h.reduce((s, b) => s + (b.choix.achats.length ? 0 : b.depense), 0),
    enAchats: h.reduce((s, b) => s + (b.choix.achats.length ? b.depense : 0), 0),
    final,
    bonneFinale: bonne.length ? bonne[bonne.length - 1] : final,
    premiereAnnee: etat.anneeVert ?? (premier > 0 ? anneeDuPoint(premier) : null),
    anneeDefinitive: final >= 0 ? Math.max(1, anneeDuPoint(dernierRouge + 1)) : null,
  };
}

/** Une phrase, tirée uniquement de faits de la partie : pas de cause supposée. */
export function verdict(r: Resume, graine: number): string {
  const ecart = r.bonneFinale - r.final;
  const n = r.achats.length;
  // un devis signé à la porte, une grosse réparation : dépensé sans passer par « Ma maison »
  const { imprevus } = r;
  const nb = r.achats.filter((a) => a.achat === 'batterie').length;
  const autre = Math.abs(Math.trunc(graine)) % 2 === 1;
  const fois = (k: number) => (k === 1 ? 'une fois' : `${k}${ESP}fois`);

  if (Math.abs(ecart) < 1) return `Tu fais exactement aussi bien que notre bonne stratégie, avec la même météo.`;
  if (r.final < 0 && ecart < 0) {
    return `Partie difficile : notre bonne stratégie finit encore plus bas que toi, de ${euros(ecart)}.`;
  }
  if (r.final >= 0) {
    if (ecart <= 0) {
      return autre
        ? `Bravo, tu finis au-dessus de notre bonne stratégie, calculée avec la même météo.`
        : `Belle partie : même notre bonne stratégie termine derrière toi.`;
    }
    if (r.final >= r.bonneFinale * 0.85) {
      return autre
        ? `Presque tout le gain possible est dans ta poche : il ne manque que ${euros(ecart)}.`
        : `Très bien joué, tu termines à ${euros(ecart)} de la bonne stratégie.`;
    }
    if (n === 0 && imprevus < 200) {
      return autre
        ? `Sans rien acheter, ton installation s'est payée toute seule, mais il restait ${euros(ecart)} à aller chercher.`
        : `Ta petite installation est remboursée sans un seul achat : prudent, mais ${euros(ecart)} sous la bonne stratégie.`;
    }
    if (r.anneeDefinitive !== null && r.anneeDefinitive >= 15) {
      return autre
        ? `C'est remboursé, mais tard : il restait peu d'années pour en profiter.`
        : `Le remboursement est arrivé tard, mais il est arrivé : tu termines du bon côté.`;
    }
    return autre
      ? `Ton toit te rapporte de l'argent, avec encore ${euros(ecart)} de marge à trouver.`
      : `Pari réussi : tout est remboursé, et la bonne stratégie montre qu'on peut gagner ${euros(ecart)} de plus.`;
  }

  if (imprevus >= 1000 && imprevus > r.enAchats) {
    return autre
      ? `Réparations et réponses aux imprévus ont coûté ${euros(imprevus)} : c'est ce qui te laisse dans le rouge.`
      : `Ce sont les imprévus qui pèsent : ${euros(imprevus)} sortis en réponses et en réparations.`;
  }
  if (n === 0) {
    return autre
      ? `Rien n'a été ajouté sur le toit, et la petite installation seule n'a pas fini de se rembourser.`
      : `Sans achat, le départ dans le rouge n'a pas été tout à fait effacé en 20 ans.`;
  }
  if (nb >= 2 && nb >= n / 2) {
    return autre
      ? `Tu as agrandi la batterie ${fois(nb)}, et 20 ans n'ont pas suffi à tout rembourser.`
      : `Beaucoup de batterie, achetée ${fois(nb)} : la facture a baissé, mais moins que ce que tout a coûté.`;
  }
  if (r.premiereAnnee !== null) {
    return `Tu étais dans le vert en année ${r.premiereAnnee}, puis le compte a replongé sans avoir le temps de remonter.`;
  }
  return autre
    ? `Les économies n'ont pas suffi : il manque encore ${euros(r.final)} pour tout rembourser.`
    : `Tes factures ont baissé, mais 20 ans n'ont pas suffi pour rembourser tout ce que tu as acheté.`;
}

export function listeAchats(r: Resume): { achat: Achat; fois: number }[] {
  return [...ACHATS]
    .map((achat) => ({ achat, fois: r.achats.filter((a) => a.achat === achat).length }))
    .filter((x) => x.fois > 0);
}

/** Description complète de la courbe pour un lecteur d'écran. */
export function resumeCourbe(r: Resume): string {
  const mini = Math.min(...r.comptes);
  const phrases = [
    `Ton compte part de ${eurosSignes(r.comptes[0])} et termine à ${eurosSignes(r.final)}.`,
    `Son point le plus bas est ${eurosSignes(mini)}, en année ${Math.max(1, anneeDuPoint(r.comptes.indexOf(mini)))}.`,
    r.premiereAnnee === null ? 'Il ne passe jamais dans le vert.' : `Il passe dans le vert en année ${r.premiereAnnee}.`,
    r.achats.length === 0
      ? 'Aucun achat.'
      : `Achats : ${r.achats.map((a) => `${NOMS_ACHATS[a.achat][0]} en année ${anneeDuPoint(a.point)}`).join(', ')}.`,
    `La bonne stratégie termine à ${eurosSignes(r.bonneFinale)}.`,
  ];
  return phrases.join(' ');
}

export interface Moment { annee: number; titre: string; texte: string }
/** Ce qui est arrivé, et ce que le joueur a décidé : un moment par saison où il s'est passé quelque chose. */
export function momentsVecus(etat: Etat): Moment[] {
  return etat.historique.flatMap((b) => {
    const compte = new Map<Achat, number>();
    b.choix.achats.forEach((a) => compte.set(a, (compte.get(a) ?? 0) + 1));
    const achete = [...compte].map(([a, n]) => `${NOMS_ACHATS[a][0]}${n > 1 ? ` ×${n}` : ''}`).join(', ');
    const vie = b.histoire ? [{ annee: b.annee, titre: b.histoire.titre, texte: `Tu as choisi : ${b.histoire.reponse.toLowerCase().replace(/[\s\u00a0\u202f]*[!.]$/, "")}.` }] : [];
    const achat = achete ? [{ annee: b.annee, titre: 'Achat', texte: `${achete[0]!.toUpperCase()}${achete.slice(1)}.` }] : [];
    const vert = b.passageAuVert ? [{ annee: b.annee, titre: 'Dans le vert !', texte: `Ton compte passe à ${eurosSignes(b.compteApres)}.` }] : [];
    return [...vie, ...achat, ...vert];
  });
}

/** D'où vient l'argent : le départ, le soleil et les horaires, les gestes sobres, les dépenses. La somme fait le score. */
export function composition(etat: Etat): { depart: number; soleil: number; gestes: number; depenses: number } {
  const h = etat.historique;
  const somme = (f: (b: Etat['historique'][number]) => number): number => h.reduce((t, b) => t + f(b), 0);
  const gestes = somme((b) => b.gainGestes);
  return { depart: h[0]?.compteAvant ?? etat.compte, soleil: somme((b) => b.gain) - gestes, gestes, depenses: -somme((b) => b.depense) };
}

export function nomDuPoint(p: number): string {
  if (p === 0) return 'Départ';
  return `Année ${anneeDuPoint(p)}, ${p % 2 === 1 ? 'été' : 'hiver'}`;
}
