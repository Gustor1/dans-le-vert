// UNE phrase par bilan, tirée des choix du joueur.
// Le poids d'une cause est en euros : la même journée est recalculée avec un autre choix, et on compare.
// Une phrase n'est proposée que si les flux (kWh) la prouvent.
import type { Achat, Appareil, Bilan, Douche, Etat, FluxPeriode, Heure, Meteo, ModeBatterie, Periode, Plage, Saison } from './types';
import { effetEvenement, suiteEvenement } from '../evenements/index';
import { preparer } from './achats';
import { douchesDuJour } from './eau';
import { compterEuros, factureReference, type Prix } from './economie';
import { appareilDuFoyer, consommationDuJour, pasCreux, repartirProduction, simulerSaison, type Courbe } from './energie';
import { bruit, empechement, facteurFamille, humeur, penible } from './famille';
import { foyerDe, type Foyer } from './foyers';
import { dansPlage, dansPlages, direHeure, modulo, pasDeLHeure, recouvrement } from './horloge';
import { CIELS, EFFET_METEO, JOURS, SIMULTANEITE } from './hypotheses';

type BilanSansPhrase = Omit<Bilan, 'phrase'>;
type Heures = Record<Appareil, Heure>;
interface Cause {
  /** € de la saison */
  poids: number;
  variantes: string[];
  /** Un choix qui a coûté de l'argent : il s'efface moins vite quand il se répète. */
  regret?: boolean;
  /** Au plus `max` phrases de cette famille par partie. */
  limite?: { famille: RegExp; max: number };
}

export const LONGUEUR_MAX = 130;
/** Une phrase ne revient jamais avant ce nombre de tours. */
export const TOURS_SANS_REPETER = 4;
/** En dessous, un flux (kWh par jour) est trop petit pour qu'on en parle. */
const SEUIL = 0.2;
/** En dessous, une différence (€ sur la saison) ne vaut pas un conseil. */
const EUROS_MIN = 3;
/** Un bon choix compte moins qu'un choix à améliorer, une remarque générale encore moins. */
const PART_BON_CHOIX = 0.25;
const PART_REMARQUE = 0.05;
const POIDS_LECON = 0.6;
/** Un événement vient d'être tranché par le joueur : on en parle, sauf si autre chose a coûté nettement plus. */
const POIDS_EVENEMENT = 15;
/** Ce que « pèse » une nuit ou une douche gâchée, en face des euros. */
const POIDS_VIE = { reveil: 14, coucher: 5, froide: 24, tiede: 11 } as const;
/** L'heure à laquelle on compare un bon choix : on rentre à la maison et on lance tout. */
const HEURE_DU_RETOUR = 18;
const RANG: Record<Meteo, number> = { gris: 0, nuages: 1, soleil: 2 };
const RANG_EAU: Record<Douche['eau'], number> = { froide: 0, tiede: 1, chaude: 2 };
const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];
const NOM: Record<Appareil, { sujet: string; objet: string; court: string; depart: string; fait: string; pronom: string }> = {
  machine: { sujet: 'Ta machine', objet: 'ta machine', court: 'machine', depart: 'est partie', fait: 'a tourné', pronom: 'elle' },
  ballon: { sujet: 'Ton chauffe-eau', objet: 'ton chauffe-eau', court: 'chauffe-eau', depart: "s'est lancé", fait: 'a chauffé', pronom: 'il' },
  voiture: { sujet: 'Ta voiture', objet: 'ta voiture', court: 'voiture', depart: "s'est mise à charger", fait: 'a chargé', pronom: 'elle' },
};
const ACHAT: Record<Achat, { sujet: string; coute: string; replonge: string; travail: string }> = {
  kit: { sujet: 'Ton petit kit', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  panneau: { sujet: 'Tes nouveaux panneaux', coute: 'coûtent', replonge: 'te replongent', travail: 'leur' },
  batterie: { sujet: 'Ta nouvelle batterie', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  pilotage: { sujet: 'Ton pilotage automatique', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  thermo: { sujet: 'Ton nouveau chauffe-eau', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  visite: { sujet: 'Ta visite d\'entretien', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  onduleur: { sujet: 'Ton onduleur neuf', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  'batterie-neuve': { sujet: 'Ta batterie neuve', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  'panneaux-neufs': { sujet: 'Tes panneaux neufs', coute: 'coûtent', replonge: 'te replongent', travail: 'leur' },
};

const euros = (x: number): string => `${Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+$)/g, '\u202f')} €`;
const kwh = (x: number): string => `${(Math.round(x * 10) / 10).toString().replace('.', ',')} kWh`;
const centimes = (prix: number): string => {
  const c = Math.round(prix * 100);
  return c < 1 ? "moins d'un centime" : c === 1 ? '1 centime' : `${c} centimes`;
};
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const liste = (noms: string[]): string => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);
const cette = (s: Saison): string => (s === 'ete' ? 'cet été' : 'cet hiver');
const direPlages = (l: readonly Plage[]): string => l.map((p) => `de ${direHeure(p.debut)} à ${direHeure(p.fin)}`).join(' et ');
const de = (qui: string): string => (/^[AEIOUYÉÈ]/.test(qui) ? `d'${qui}` : `de ${qui}`);
const flux = (b: BilanSansPhrase, periode: Periode): FluxPeriode => b.flux.find((f) => f.periode === periode)!;
const part = (j: Bilan['jour']): number => (j.consommee > 0 ? Math.round((100 * j.solaireUtilisee) / j.consommee) : 0);

export function phraseDuBilan(b: BilanSansPhrase, avant: Etat): string {
  const m = creerMonde(b, avant);
  const passees = avant.historique.map(empreinteDuBilan);
  const apprendre = b.tour < 2 && !m.automatique && !avant.evenement;
  // Les deux premiers tours : un seul appareil à régler, la phrase ne parle que de lui.
  const lecon = (): string | null => (apprendre ? choisir(causesAppareils(b, m, [b.tour === 0 ? 'machine' : 'ballon'], true), b.annee, passees) : null);
  return (b.tour === 0 ? lecon() : null)
    ?? choisir(causesMajeures(b, avant, m), b.annee, passees)
    ?? lecon()
    ?? choisir([...causesEvenement(b, avant, m), ...causesDuJour(b, avant, m)], b.annee, passees)
    ?? finir(`Ta maison a acheté ${kwh(b.jour.achetee)} par jour au réseau ${cette(b.saison)}`);
}

/** La cause la plus lourde en euros, moins ce qui a déjà été dit. Jamais une phrase dite dans les derniers tours. */
function choisir(causes: Cause[], annee: number, passees: string[]): string | null {
  const recentes = passees.slice(-TOURS_SANS_REPETER);
  let meilleur: { poids: number; textes: string[] } | null = null;
  for (const c of causes) {
    if (c.limite && passees.filter((p) => c.limite!.famille.test(p)).length >= c.limite.max) continue;
    const textes = c.variantes.map(finir).filter((v) => v.length <= LONGUEUR_MAX);
    const empreintes = textes.map(empreinte);
    const dites = (c.regret ? passees.slice(-8) : passees).filter((p) => empreintes.includes(p)).length;
    const poids = c.poids / (1 + dites * (c.regret ? 0.5 : 0.7));
    const neufs = textes.filter((_, i) => !recentes.includes(empreintes[i]!));
    if (poids > 0 && neufs.length > 0 && poids > (meilleur?.poids ?? 0)) {
      // D'abord celles que le joueur n'a jamais lues.
      const inedits = neufs.filter((t) => !passees.includes(empreinte(t)));
      meilleur = { poids, textes: inedits.length > 0 ? inedits : neufs };
    }
  }
  return meilleur ? meilleur.textes[(annee - 1) % meilleur.textes.length]! : null;
}

/** Deux phrases qui ne diffèrent que par leurs nombres et leurs heures sont la même phrase. */
const empreinte = (s: string): string => (s ?? '').replace(/minuit|\d+\u00a0h(\u00a0\d\d)?/g, '#h').replace(/[\d\u202f,]+/g, '#');
/** L'historique est relu à chaque tour, et des milliers de fois quand on cherche la bonne stratégie. */
const memoire = new WeakMap<Bilan, string>();
function empreinteDuBilan(h: Bilan): string {
  let e = memoire.get(h);
  if (e === undefined) memoire.set(h, e = empreinte(h.phrase));
  return e;
}
/** Point final et espaces insécables, pour qu'un « : » ou un « € » ne passe jamais seul à la ligne. */
const finir = (s: string): string => `${s}.`.replace(/ ([:€»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/ kWh/g, '\u00a0kWh');

// ---------------------------------------------------------------- la même journée, avec d'autres choix

interface Variation { heures?: Partial<Heures>; mode?: ModeBatterie; soir?: number; soleil?: number }
interface Essai { gain: number; vendu: number; achete: number; achatPlein: number; stocke: number }
interface Monde {
  f: Foyer;
  saison: Saison;
  capacite: number;
  prix: Prix;
  /** Heures réelles des appareils : celles du joueur, ou celles du pilotage. */
  heures: Heures;
  automatique: boolean;
  production: Courbe;
  plages: readonly Plage[];
  presents: Appareil[];
  /** La journée si un choix avait été différent. */
  essai(v?: Variation): Essai;
  duree(a: Appareil): number;
  /** Heures creuses pendant que l'appareil tourne. */
  creuses(a: Appareil, h: Heure): number;
  /** Part de la consommation de la maison venue directement du soleil pendant que l'appareil tourne. */
  partSoleil(a: Appareil, h: Heure): number;
}

function creerMonde(b: BilanSansPhrase, avant: Etat): Monde {
  const { foyer, saison, heures } = b;
  const f = foyerDe(foyer);
  const effet = effetEvenement(avant, b.choix.evenement ?? '');
  const facteurSoir = effet.facteurConsoSoir * facteurFamille(avant.moral);
  const prix: Prix = {
    plein: avant.prixPlein * (1 + effet.hausseprix), creux: avant.prixCreux * (1 + effet.hausseprix), vente: avant.prixVente,
  };
  const maison = preparer(avant, b.choix).etat;
  const capacite = maison.batterie;
  const creux = pasCreux(foyer, saison);
  const plages = f.heuresCreuses[saison];
  const production = repartirProduction(saison, b.jour.produite);
  const jours = CIELS[saison].map((c) => repartirProduction(saison, b.jour.produite * c));
  const reference = factureReference(b.temoin, saison, avant.voiture, prix);
  const deja = new Map<string, Essai>();
  const duree = (a: Appareil): number => appareilDuFoyer(f, a, saison).duree;
  return {
    f, saison, capacite, prix, heures, production, plages, duree,
    automatique: maison.pilotage,
    presents: APPAREILS.filter((a) => a !== 'voiture' || avant.voiture),
    essai(v = {}) {
      const h = { ...heures, ...v.heures };
      const mode = v.mode ?? b.choix.batterie;
      const cle = `${h.machine}|${h.ballon}|${h.voiture}|${mode}|${v.soir ?? ''}|${v.soleil ?? ''}`;
      let r = deja.get(cle);
      if (!r) {
        const j = simulerSaison(saison, b.jour.produite * (v.soleil ?? 1), consommationDuJour(foyer, saison, h, avant.voiture, v.soir ?? facteurSoir), creux, capacite, mode);
        r = {
          gain: compterEuros(j, saison, reference, prix).gain, vendu: j.vendu, achete: j.achatPlein + j.achatCreux, achatPlein: j.achatPlein,
          stocke: j.flux.reduce((n, x) => n + x.panneauxVersBatterie, 0),
        };
        deja.set(cle, r);
      }
      return r;
    },
    creuses: (a, h) => recouvrement(h, duree(a), plages),
    partSoleil(a, h) {
      const conso = consommationDuJour(foyer, saison, { ...heures, [a]: h }, avant.voiture, facteurSoir);
      let direct = 0, total = 0;
      for (const i of pasDe(h, duree(a))) { direct += (SIMULTANEITE * jours.reduce((s, p) => s + Math.min(p[i]!, conso[i]!), 0)) / jours.length; total += conso[i]!; }
      return direct / total;
    },
  };
}

const pasDe = (h: Heure, duree: number): number[] => Array.from({ length: Math.round(duree * 2) }, (_, k) => modulo(pasDeLHeure(h) + k));
const ecartHoraire = (x: Heure, y: Heure): number => { const d = Math.abs(x - y); return Math.min(d, 24 - d); };
/** Vrai si personne ne dort pendant que la machine tourne. */
const calme = (f: Foyer, h: Heure): boolean => bruit(f.id, h).length === 0;

/** Les douches qui seraient moins chaudes si l'eau chauffait à `h`. */
const eauPerdue = (m: Monde, douches: Douche[], h: Heure): Douche[] =>
  douchesDuJour(m.f.id, m.saison, h).filter((d, i) => RANG_EAU[d.eau] < RANG_EAU[douches[i]!.eau]);

/**
 * La meilleure heure ronde, parmi celles que `ok` accepte : à peu de chose près la plus rentable, et la plus proche de l'heure choisie.
 * Jamais une heure impossible, jamais une heure qui gâche la vie de la famille.
 */
function meilleureHeure(m: Monde, a: Appareil, ok: (h: Heure) => boolean = () => true): { h: Heure; gain: number } | null {
  const essais: { h: Heure; gain: number }[] = [];
  for (let h = 0; h < 24; h++) {
    if (empechement({ moral: 0, foyer: m.f.id }, a, m.saison, h) || penible(m.f.id, a, m.saison, h) || (a === 'machine' && !calme(m.f, h)) || !ok(h)) continue;
    essais.push({ h, gain: m.essai({ heures: { [a]: h } }).gain });
  }
  if (essais.length === 0) return null;
  const max = Math.max(...essais.map((e) => e.gain));
  const marge = Math.max(1, 0.05 * (max - m.essai().gain));
  return essais.filter((e) => e.gain >= max - marge).reduce((x, y) => (ecartHoraire(y.h, m.heures[a]) < ecartHoraire(x.h, m.heures[a]) ? y : x));
}

// ---------------------------------------------------------------- ce qui passe avant la journée

/** Passage au vert, achat, grosse réparation. */
function causesMajeures(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  if (b.passageAuVert && b.compteApres >= 0) {
    const chezToi = b.factureSansPanneaux - b.factureReseau;
    const v = ['Te voilà dans le vert : ton installation a remboursé tout ce qu\'elle t\'a coûté'];
    if (chezToi > b.recetteVente && b.recetteVente >= 1) {
      v.unshift(`Te voilà dans le vert, surtout grâce au soleil utilisé chez toi : ${euros(chezToi)} ${cette(b.saison)}, contre ${euros(b.recetteVente)} de vente`);
    }
    return [{ poids: 1, variantes: v }];
  }

  const causes: Cause[] = [];
  const coutEvenement = Math.min(b.depense, coutOption(avant, b.choix.evenement));
  const { achats } = b.choix;
  const coutAchats = achats.length ? b.depense - coutEvenement : 0;
  if (coutAchats >= 1) {
    // Deux fois le même achat se raconte comme un seul ; un mélange, par son total.
    const seul = new Set(achats).size === 1 ? achats[0]! : null;
    causes.push({ poids: coutAchats, variantes: seul ? phrasesAchat(b, avant, seul, coutAchats, m) : phrasesPanier(b, coutAchats, achats.length) });
  }

  const prix = euros(coutEvenement);
  if (b.choix.evenement === 'panne-reparer' && coutEvenement >= 1) {
    causes.push({ poids: coutEvenement, variantes: [
      `Onduleur remplacé pour ${prix} : tes panneaux produisent de nouveau normalement, ${kwh(b.jour.produite)} par jour`] });
  }
  if (b.choix.evenement === 'batterie-remplacer' && coutEvenement >= 1) {
    const reste = 20 - b.annee;
    causes.push({ poids: coutEvenement, variantes: [
      (2 * reste + 1) * gainMax(b, avant) < coutEvenement
        ? `Batterie remplacée pour ${prix} : si près de la fin, elle n'aura sans doute pas le temps de rembourser ce prix`
        : `Batterie remplacée pour ${prix} : il te reste ${reste} an${reste > 1 ? 's' : ''} pour qu'elle rembourse ce prix`] });
  }
  return causes;
}

/** Le meilleur gain des dernières saisons : un été rapporte plus qu'un hiver. */
const gainMax = (b: BilanSansPhrase, avant: Etat): number => Math.max(b.gain, ...avant.historique.slice(-2).map((h) => h.gain));

function phrasesPanier(b: BilanSansPhrase, cout: number, nombre: number): string[] {
  const prix = euros(cout), reste = 20 - b.annee;
  return [
    b.compteAvant >= 0 && b.compteApres < 0
      ? `${nombre} achats d'un coup : ${prix}, et te revoilà dans le rouge pour un moment`
      : `${nombre} achats d'un coup, ${prix} : il te reste ${reste} an${reste > 1 ? 's' : ''} pour que tout ça se rembourse`,
  ];
}

function phrasesAchat(b: BilanSansPhrase, avant: Etat, achat: Achat, cout: number, m: Monde): string[] {
  const { sujet, coute, replonge, travail } = ACHAT[achat];
  const prix = euros(cout);
  const debut = b.compteAvant >= 0 && b.compteApres < 0 ? `${sujet} ${replonge} dans le rouge (${prix})` : `${sujet} ${coute} ${prix}`;
  // L'entretien ne rapporte rien tout de suite : il évite une panne, ou rajeunit le matériel.
  switch (achat) {
    case 'visite': return [`Visite d'entretien, ${prix} : elle ne rapporte rien cette année, mais ton onduleur devrait tenir plus longtemps`];
    case 'onduleur': return [`Onduleur changé avant la panne, ${prix} : pas de saison perdue, mais l'ancien marchait encore`];
    case 'panneaux-neufs': return [`Panneaux neufs, ${prix} : les anciens produisaient encore presque autant, ce prix sera très long à rembourser`];
    case 'thermo': return [`${sujet} ${coute} ${prix} : il chauffe la même eau avec trois fois moins de courant, chaque jour de l'année`];
    default:
  }
  // Un achat qui n'a pas travaillé, ou mal : c'est l'explication la plus utile.
  if ((achat === 'batterie' || achat === 'batterie-neuve') && b.jour.stockee < 0.05) {
    if (b.choix.batterie === 'vendre' && b.jour.vendue >= SEUIL) return [`${debut} et n'a pas encore servi : tu as choisi de vendre ton soleil`, `${debut}, mais tu vends ton soleil : elle n'a pas encore servi`];
    if (b.choix.batterie !== 'vendre') return [`${debut} et n'a presque rien stocké : ta maison n'avait pas de soleil en trop`, `${debut}, mais sans soleil en trop, elle n'a presque rien à stocker`];
  }
  if ((achat === 'panneau' || achat === 'kit') && b.jour.vendue > b.jour.produite * 0.4 && b.jour.vendue >= 1) {
    return [`${debut} : sur ${kwh(b.jour.produite)} produits par jour, ${kwh(b.jour.vendue)} sont vendus presque rien`];
  }
  if (achat === 'pilotage') {
    const mieux = m.essai().gain - m.essai({ heures: b.choix.appareils }).gain;
    if (mieux >= EUROS_MIN) return [`${debut}, mais il a déjà choisi de meilleures heures : ${euros(mieux)} de mieux ${cette(b.saison)}`];
  }
  // Même si TOUT le gain venait de cet achat, il ne serait pas remboursé avant la fin.
  if ((2 * (20 - b.annee) + 1) * gainMax(b, avant) < cout) {
    return b.annee >= 13
      ? [`${debut} : si près de la fin, tu n'auras sans doute pas le temps de récupérer ce prix`]
      : [`${debut} : avec tes heures actuelles, 20 ans ne suffiront pas à récupérer ce prix`];
  }
  if (b.compteApres >= 0) return [`${debut}, et tu restes quand même dans le vert`];
  if (b.compteAvant >= 0) return [`${sujet} ${replonge} dans le rouge : ${prix} à rembourser avec les économies des prochaines années`];
  const v = [`${debut} : ton compte descend maintenant, et c'est ${travail} travail des prochaines années qui compte`];
  if (b.gain >= 1 && b.gain < cout) v.unshift(`${debut}, et ton installation t'a rapporté ${euros(b.gain)} ${cette(b.saison)} : le remboursement prendra du temps`);
  return v;
}

const coutOption = (avant: Etat, id: string | null): number => Math.max(0, avant.evenement?.options.find((o) => o.id === id)?.cout ?? 0);

// ---------------------------------------------------------------- les événements

function causesEvenement(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const id = b.choix.evenement;
  if (!avant.evenement || !id) return [];
  /** Gain en plus (positif) ou en moins si le joueur avait pris l'autre option, hors prix de l'option. */
  const autre = (option: string): number => m.essai({ soir: effetEvenement(avant, option).facteurConsoSoir * facteurFamille(avant.moral) }).gain - m.essai().gain;
  const cout = euros(coutOption(avant, id));
  const dire = (poids: number, ...variantes: string[]): Cause[] => [{ poids: Math.max(POIDS_EVENEMENT, poids), variantes }];
  const j = b.jour;
  const cet = cette(b.saison);

  switch (id) {
    case 'canicule-clim': {
      const plus = autre('canicule-ventilateur');
      if (plus < 1) return dire(0, 'Canicule : ton soleil et ta batterie ont suffi pour la clim, elle ne t\'a presque rien coûté');
      return dire(plus, `Canicule : la clim t'a pris environ ${euros(plus)} de courant de plus qu'un ventilateur à ${euros(coutOption(avant, 'canicule-ventilateur'))}`);
    }
    case 'canicule-ventilateur': {
      const evite = -autre('canicule-clim');
      return dire(evite, evite > coutOption(avant, id)
        ? `Canicule : ton ventilateur à ${cout} t'a évité environ ${euros(evite)} de courant pour la clim`
        : `Canicule : ton ventilateur a coûté ${cout}, la clim t'aurait pris environ ${euros(evite)} de courant`);
    }
    case 'gris-film': {
      const evite = -autre('gris-rien');
      return dire(evite, evite > coutOption(avant, id)
        ? `Hiver gris : ton film à ${cout} sur les fenêtres t'a évité environ ${euros(evite)} de courant le soir`
        : `Hiver gris : ton film sur les fenêtres a coûté ${cout}, et t'a évité environ ${euros(evite)} de courant le soir`);
    }
    case 'gris-rien': {
      const plus = autre('gris-film');
      const film = coutOption(avant, 'gris-film');
      if (plus > film * 1.2) return dire(plus, `Hiver gris : isoler les fenêtres pour ${euros(film)} t'aurait évité environ ${euros(plus)} de courant le soir`);
      return dire(plus, `Hiver gris : tes panneaux n'ont produit que ${kwh(j.produite)} par jour, le réseau a fourni ${100 - part(j)} % de ton courant`);
    }
    case 'prix-veilles': {
      const evite = -autre('prix-laisser');
      return dire(evite, evite > coutOption(avant, id)
        ? `Le courant augmente : couper les veilles t'a coûté ${cout} et évité environ ${euros(evite)} d'achats`
        : `Le courant augmente : tes multiprises ont coûté ${cout}, pour environ ${euros(evite)} de courant évité ${cet}`);
    }
    case 'prix-laisser': {
      const plus = autre('prix-veilles');
      const prix = coutOption(avant, 'prix-veilles');
      return dire(plus, plus > prix * 1.2
        ? `Le courant augmente : couper les veilles pour ${euros(prix)} t'aurait évité environ ${euros(plus)} d'achats`
        : `Le courant augmente : tu en achètes encore ${kwh(j.achetee)} par jour, mais ton soleil t'évite le reste`);
    }
    case 'panne-attendre': {
      const perdu = m.essai({ soleil: 1 / effetEvenement(avant, id).facteurProduction }).gain - m.essai().gain;
      return dire(perdu,
        `En panne, tes panneaux n'ont produit que ${kwh(j.produite)} par jour : attendre t'a fait perdre environ ${euros(perdu)}`,
        `Panne pas encore réparée : environ ${euros(perdu)} de soleil perdus ${cet}, à comparer au prix de la réparation`);
    }
    case 'batterie-menager':
      return dire(0, `Tu ménages ta batterie : elle garde ${kwh(m.capacite)} au lieu de ${kwh(avant.batterie)}, mais elle devrait tenir`);
    case 'batterie-garder':
      return dire(0, `Tu continues à fond avec ta vieille batterie : rien ne change ${cet}, mais elle peut lâcher`);
    case 'batterie-finir':
      return dire(0, `Ta batterie a lâché : elle ne peut plus garder que ${kwh(m.capacite)}, contre ${kwh(avant.batterieNeuve)} à neuf`);
    default: {
      const suite = suiteEvenement(avant, id);
      if (suite) return dire(coutOption(avant, id), suite);
      return dire(0, `${avant.evenement.titre} : ton soleil a couvert ${part(j)} % des besoins de ta maison`);
    }
  }
}

// ---------------------------------------------------------------- la journée

function causesDuJour(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  return [
    ...(m.automatique ? causesPilotage(b, m) : causesAppareils(b, m, m.presents, false)),
    ...causesMoral(b, avant, m), ...causesBatterie(b, m), ...remarques(b, avant, m),
  ];
}

interface Conseil { a: Appareil; h: Heure; v: Heure; manque: number }

/** Les heures choisies par le joueur : ce qu'elles ont coûté, rapporté, et ce que la famille en a pensé. */
function causesAppareils(b: BilanSansPhrase, m: Monde, appareils: readonly Appareil[], apprendre: boolean): Cause[] {
  const causes: Cause[] = [];
  const actuel = m.essai();
  const conseils: Conseil[] = [];
  for (const a of appareils) {
    const h = m.heures[a];
    const reveille = a === 'machine' && !calme(m.f, h);
    if (a === 'machine') causes.push(...causesBruit(m));
    if (a === 'ballon') causes.push(...causesDouches(b, m));

    // Un conseil qui refroidit l'eau de quelqu'un ne vaut que s'il rapporte vraiment, et la phrase le dit.
    const doux = meilleureHeure(m, a, (x) => a !== 'ballon' || eauPerdue(m, b.douches, x).length === 0);
    const tous = a === 'ballon' ? meilleureHeure(m, a) : doux;
    const gagneDoux = (doux?.gain ?? -Infinity) - actuel.gain, gagneTous = (tous?.gain ?? -Infinity) - actuel.gain;
    const perdus = tous && gagneDoux < gagneTous * 0.5 ? eauPerdue(m, b.douches, tous.h) : [];
    if (perdus.length > 0 && gagneTous >= 4 * EUROS_MIN) {
      const c = { a, h, v: tous!.h, manque: gagneTous };
      // Un joueur qui ménage la douche l'a choisi : on lui dit le prix quelques fois, puis on parle d'autre chose.
      causes.push({ poids: c.manque * 0.6, regret: true, variantes: phrasesEchange(b, m, c, perdus),
        limite: { famille: /évite l'eau|aurait eu l'eau|aurait été pour/, max: 5 } });
    } else if (doux && gagneDoux >= EUROS_MIN) {
      const c = { a, h, v: doux.h, manque: gagneDoux };
      conseils.push(c);
      // La machine qui réveille : la phrase sur le sommeil dit déjà l'heure tranquille et ce qu'elle rapporte.
      if (!reveille) causes.push({ poids: c.manque, regret: true, variantes: phrasesRegret(b, m, c) });
    } else if (!reveille && !penible(m.f.id, a, m.saison, h)) {
      causes.push(...causesBonChoix(b, m, a, doux?.gain ?? -Infinity));
    }
    if (apprendre) causes.push({ poids: 0.01, variantes: [`${NOM[a].sujet} ${NOM[a].depart} à ${direHeure(h)} : change son heure et regarde ce que ça change le soir`] });
  }
  if (!apprendre) causes.push(...causesEnsemble(m, conseils));
  return causes;
}

function phrasesEchange(b: BilanSansPhrase, m: Monde, { a, h, v, manque }: Conseil, perdus: Douche[]): string[] {
  const d = perdus.reduce((x, y) => (RANG_EAU[y.eau] < RANG_EAU[x.eau] ? y : x));
  const eau = d.eau === 'froide' ? 'froide' : 'tiède';
  const debut = `À ${direHeure(v)}, ${NOM[a].objet} t'aurait rapporté ${euros(manque)} de plus ${cette(m.saison)}`;
  const deja = b.douches.filter((x) => x.eau !== 'chaude');
  const alors = douchesDuJour(m.f.id, m.saison, v);
  // Quelqu'un d'autre a déjà l'eau tiède aujourd'hui, et ne l'aurait plus.
  const sauve = deja.find((x) => alors.some((y) => y.qui === x.qui && y.heure === x.heure && y.eau === 'chaude'));
  if (sauve) return [`${debut}, et l'eau ${eau} aurait été pour ${d.qui} au lieu ${de(sauve.qui)}`];
  return [
    `${debut}, mais ${d.qui} aurait eu l'eau ${eau} à ${direHeure(d.heure)}`,
    `Chauffer l'eau à ${direHeure(h)} plutôt qu'à ${direHeure(v)} te coûte ${euros(manque)} ${cette(m.saison)}, mais ${d.qui} évite l'eau ${eau}`,
  ];
}

function phrasesRegret(b: BilanSansPhrase, m: Monde, { a, h, v, manque }: Conseil): string[] {
  const { sujet, objet, depart, pronom } = NOM[a];
  const cet = cette(m.saison);
  const [H, V] = [direHeure(h), direHeure(v)];
  const plus = `${euros(manque)} de plus ${cet}`;
  const actuel = m.essai(), mieux = m.essai({ heures: { [a]: v } });
  const duree = m.duree(a), ici = m.creuses(a, h), la = m.creuses(a, v);
  const debutCreux = m.plages.find((p) => dansPlage(h, p));
  const enCreuses = la >= duree * 0.7 && dansPlages(v, m.plages) ? 'en heures creuses' : 'en partie en heures creuses';
  const paieCher = actuel.achatPlein - mieux.achatPlein >= SEUIL;
  const soleilVendu = actuel.vendu - mieux.vendu >= SEUIL && actuel.achete - mieux.achete >= SEUIL;
  const v1: string[] = [];

  // La météo a-t-elle trompé le joueur ?
  if (b.meteo !== b.meteoPrevue) {
    const soleil = EFFET_METEO[b.meteoPrevue] / EFFET_METEO[b.meteo];
    const bonSiPrevu = m.essai({ soleil, heures: { [a]: v } }).gain - m.essai({ soleil }).gain < 1;
    if (bonSiPrevu && RANG[b.meteo] < RANG[b.meteoPrevue] && m.partSoleil(a, h) > 0.05 && actuel.achete - mieux.achete > -SEUIL) {
      return [`Le soleil a été plus timide que prévu : à ${H}, ${objet} a dû acheter du courant, et tu y perds ${euros(manque)}`,
        `Moins de soleil que prévu ${cet} : à ${V}, ${objet} t'aurait rapporté ${euros(manque)} de plus`];
    }
    if (bonSiPrevu && RANG[b.meteo] > RANG[b.meteoPrevue] && soleilVendu) {
      return [`Il a fait plus beau que prévu : à ${V}, ${objet} aurait utilisé du soleil que tu as vendu, soit ${plus}`,
        `Plus de soleil que prévu ${cet} : tu en as vendu, alors que ${objet} aurait pu s'en servir à ${V}`];
    }
  }

  if (ici === 0 && soleilVendu && paieCher) {
    // Sans batterie au travail, tout le surplus de cette heure-là est vendu.
    const direct = b.choix.batterie === 'vendre' || m.capacite < SEUIL;
    v1.push(
      `${sujet} ${depart} à ${H}, en heures pleines : tu as acheté du courant alors que ton soleil ${direct ? `de ${V}` : 'en trop'} partait au réseau`,
      `${sujet} à ${H} a payé ${centimes(m.prix.plein)} le kWh, et ton soleil s'est vendu ${centimes(m.prix.vente)} : à ${V}, c'était ${euros(manque)} de mieux`,
      `À ${V}, ${objet} aurait utilisé du soleil que tu as vendu : ${plus}`);
  } else if (soleilVendu) {
    if (ici === duree) v1.push(
      `${sujet} à ${H} a profité des heures creuses, mais à ${V}, ${pronom} aurait eu ton soleil en trop : ${plus}`,
      `Les heures creuses, c'est bien, ton soleil en trop, c'est mieux : à ${V}, ${objet} t'aurait rapporté ${plus}`);
    v1.push(
      `À ${V}, ${objet} aurait utilisé du soleil que tu as vendu : ${plus}`,
      `Ton soleil en trop est parti au réseau, alors que ${objet} aurait pu s'en servir à ${V}`);
  }
  if (la > ici && paieCher) {
    const autre = m.f.heuresCreuses[m.saison === 'ete' ? 'hiver' : 'ete'];
    if (dansPlages(h, autre) && ici === 0 && recouvrement(h, duree, autre) >= 1) {
      v1.push(`Tes heures creuses ont changé de place : ${cet}, à ${H}, ${objet} a payé le prix fort`,
        `${majuscule(cet)}, tes heures creuses vont ${direPlages(m.plages)} : à ${H}, ${objet} a payé le prix fort`);
    }
    if (debutCreux && ici < duree) {
      const fin = direHeure(debutCreux.fin);
      v1.push(`À ${H}, c'était encore les heures creuses, puis plus à partir de ${fin} : ${objet} a fini au prix fort`,
        `${sujet} a débordé des heures creuses, finies à ${fin} : en partant à ${V}, tu aurais eu ${plus}`);
    } else if (ici > 0) {
      const p = m.plages.find((x) => pasDe(h, duree).includes(pasDeLHeure(x.debut)) && dansPlage(v, x));
      if (p) v1.push(`${sujet} ${depart} à ${H}, avant les heures creuses, qui commencent à ${direHeure(p.debut)} : à ${V}, tu aurais eu ${euros(manque)} de plus`);
    } else {
      v1.push(`${sujet} ${depart} à ${H}, en heures pleines : à ${V}, ${enCreuses}, tu aurais eu ${plus}`,
        `À ${H}, ${objet} a payé son courant au prix fort : tes heures creuses, ${cet}, vont ${direPlages(m.plages)}`);
    }
  }
  if (!soleilVendu && la <= ici && mieux.stocke - actuel.stocke >= SEUIL && m.partSoleil(a, h) > 0.1) {
    v1.push(`À ${H}, ${objet} a pris du soleil que ta batterie aurait gardé pour le soir : à ${V}, tu aurais eu ${plus}`);
  }
  v1.push(`À ${V} plutôt qu'à ${H}, ${objet} t'aurait rapporté ${plus}`);
  return v1;
}

function causesBonChoix(b: BilanSansPhrase, m: Monde, a: Appareil, meilleur: number): Cause[] {
  const { sujet, objet, fait } = NOM[a];
  const cet = cette(m.saison);
  const h = m.heures[a], H = direHeure(h);
  const actuel = m.essai();
  const duree = m.duree(a), ici = m.creuses(a, h), soleil = m.partSoleil(a, h);
  const causes: Cause[] = [];
  const mieux = actuel.gain - m.essai({ heures: { [a]: HEURE_DU_RETOUR } }).gain;
  const deMieux = `${euros(mieux)} de mieux qu'à ${direHeure(HEURE_DU_RETOUR)}`;

  // Personne n'est gêné, mais on paie le prix fort parce que les heures creuses sont celles du sommeil.
  if (a === 'machine' && ici === 0) {
    const creuses = Array.from({ length: 24 }, (_, x) => x).filter((x) => m.creuses(a, x) === duree);
    const dedans = creuses.map((x) => ({ x, gain: m.essai({ heures: { machine: x } }).gain })).sort((x, y) => y.gain - x.gain)[0];
    if (dedans && creuses.every((x) => !calme(m.f, x)) && dedans.gain - actuel.gain >= EUROS_MIN) {
      const perdu = euros(dedans.gain - actuel.gain);
      const dormeurs = bruit(m.f.id, dedans.x).map((d) => d.qui);
      causes.push({ poids: 6, limite: { famille: /n'a réveillé personne|aurait réveillé|laisser dormir/, max: 4 }, variantes: [
        `${sujet} à ${H} n'a réveillé personne, mais elle a payé le prix fort : tes heures creuses vont ${direPlages(m.plages)}`,
        `À ${direHeure(dedans.x)}, en heures creuses, ta machine t'aurait rapporté ${perdu} de plus, mais elle aurait réveillé ${liste(dormeurs)}`,
        `Laver à ${H} et laisser dormir ${liste(dormeurs)} : ça ne te coûte que ${perdu} sur tout ${m.saison === 'ete' ? "l'été" : "l'hiver"}`,
      ] });
    }
  }
  // Une eau tiède n'est pas un bon choix sans réserve : la phrase sur les douches dit le pour et le contre.
  if (mieux < EUROS_MIN || (a === 'ballon' && b.douches.some((d) => d.eau !== 'chaude'))) return causes;

  const v: string[] = [];
  const nuit = h >= 22 || h < 6;
  if (soleil >= 0.4 && ici >= duree / 2) {
    v.push(`${sujet} à ${H} a eu le soleil et les heures creuses en même temps : ${deMieux}`,
      `Soleil et heures creuses ensemble : ${H}, c'était une très bonne heure pour ${objet}`);
  } else if (soleil >= 0.5) {
    v.push(`${sujet} ${fait} à ${H}, surtout au soleil : c'est du courant que tu n'as pas eu à acheter`,
      `Lancer ${objet} à ${H} a payé : ton soleil a fait le travail, ${deMieux}`,
      `Ton soleil a servi pour ${objet} à ${H}, au lieu d'être vendu ${centimes(m.prix.vente)} le kWh`);
  } else if (ici === duree) {
    v.push(`${sujet} ${fait} à ${H}, entièrement en heures creuses : ${deMieux} ${cet}`,
      `Bonne heure pour ${objet} : à ${H}, en heures creuses, le kWh coûte ${centimes(m.prix.creux)} au lieu de ${centimes(m.prix.plein)}`);
    if (nuit) {
      const jour = meilleureHeure(m, a, (x) => x >= 9 && x <= 16);
      if (jour && actuel.gain - jour.gain >= EUROS_MIN && m.partSoleil(a, jour.h) < 0.5) {
        v.push(`Ton soleil n'aurait pas suffi pour ${objet} : attendre les heures creuses, à ${H}, était le bon choix`);
      }
      if (a === 'voiture' && b.jour.vendue >= SEUIL && !jour) {
        v.push(`Ta voiture est loin de la maison quand ton soleil brille : la charger à ${H}, en heures creuses, reste le mieux`);
      }
    }
  } else if (ici > 0) {
    v.push(`${sujet} à ${H} a profité en partie des heures creuses : ${deMieux} ${cet}`);
  }
  if (a === 'machine' && ici >= duree * 0.7) {
    v.unshift(`À ${H}, ta machine a tourné ${ici === duree ? '' : 'presque tout le temps '}en heures creuses, sans réveiller personne : ${deMieux} ${cet}`);
  }
  if (meilleur - actuel.gain < 1) {
    v.push(a === 'ballon'
      ? `Tu as trouvé la bonne heure pour ton chauffe-eau, ${H} : ${deMieux} ${cet}`
      : `Difficile de trouver mieux que ${H} pour ${objet} ${cet} : ${deMieux}`);
  }
  if (a === 'ballon') {
    v.push(`Eau chaude pour ${liste([...new Set(b.douches.map((d) => d.qui))])}, et ${deMieux} : ${H}, bonne heure pour ton chauffe-eau`);
  }
  if (v.length > 0) causes.push({ poids: mieux * PART_BON_CHOIX, variantes: v });
  return causes;
}

/** Plusieurs appareils mal placés à la fois : une seule cause, plus lourde. */
function causesEnsemble(m: Monde, conseils: Conseil[]): Cause[] {
  const causes: Cause[] = [];
  const cet = cette(m.saison);
  const actuel = m.essai();
  const chers = conseils.filter((c) => m.creuses(c.a, c.h) === 0 && m.creuses(c.a, c.v) === m.duree(c.a) && (c.a !== 'machine' || calme(m.f, c.h)));
  if (chers.length >= 2) {
    const mieux = m.essai({ heures: Object.fromEntries(chers.map((c) => [c.a, c.v])) });
    const noms = majuscule(liste(chers.map((c) => NOM[c.a].court)));
    if (mieux.gain - actuel.gain >= EUROS_MIN && actuel.achatPlein - mieux.achatPlein >= SEUIL) {
      causes.push({ poids: mieux.gain - actuel.gain, regret: true, variantes: [
        `${noms} en heures pleines : dans tes heures creuses, tu aurais eu ${euros(mieux.gain - actuel.gain)} de plus ${cet}`,
        `${noms} au prix fort : ${cet}, tes heures creuses vont ${direPlages(m.plages)}`,
      ] });
    }
  }
  // Deux gros appareils ensemble au soleil : chacun aurait eu assez de soleil tout seul.
  for (const c of conseils) for (const autre of m.presents) {
    if (autre === c.a) continue;
    const communs = pasDe(c.h, m.duree(c.a)).filter((i) => pasDe(m.heures[autre], m.duree(autre)).includes(i));
    if (communs.length < 2) continue;
    const conso = consommationDuJour(m.f.id, m.saison, m.heures, m.presents.includes('voiture'));
    const seul = consommationDuJour(m.f.id, m.saison, { ...m.heures, [c.a]: c.v }, m.presents.includes('voiture'));
    const somme = (x: Courbe): number => communs.reduce((n, i) => n + x[i]!, 0);
    if (somme(m.production) < somme(conso) * 0.95 && somme(m.production) >= somme(seul)) {
      causes.push({ poids: c.manque * 1.1, regret: true, variantes: [
        `${majuscule(NOM[autre].court)} et ${NOM[c.a].court} en même temps, c'était trop pour ton soleil : ${NOM[c.a].objet} à ${direHeure(c.v)} t'aurait rapporté ${euros(c.manque)} de plus`,
      ] });
    }
  }
  return causes;
}

// ---------------------------------------------------------------- la vie de la famille

function causesBruit(m: Monde): Cause[] {
  const h = m.heures.machine, H = direHeure(h);
  const genes = bruit(m.f.id, h);
  if (genes.length === 0) return [];
  const cet = cette(m.saison), toute = m.saison === 'ete' ? "l'été" : "l'hiver";
  const dormeurs = m.f.sommeil.filter((d) => genes.some((g) => g.qui === d.qui));
  const couches = dormeurs.filter((d) => dansPlage(h, d));
  const calmeH = meilleureHeure(m, 'machine');
  const echange = calmeH ? m.essai().gain - calmeH.gain : 0;
  const C = calmeH ? direHeure(calmeH.h) : '';
  const heures = Math.max(...genes.map((g) => g.gene));

  const sieste = (d: Plage): boolean => d.debut >= 9 && d.debut < 18 && recouvrement(d.debut, 4, [d]) < 4;
  if (couches.length === 0 && !sieste(dormeurs[0]!)) {
    const d = dormeurs[0]!;
    const v = [`Ta machine de ${H} tournait encore à ${direHeure(d.debut)}, quand ${d.qui} se couche`];
    if (calmeH && echange <= -EUROS_MIN) v.unshift(`Ta machine de ${H} a gêné le sommeil ${de(d.qui)} : à ${C}, personne ne dort, et tu aurais eu ${euros(echange)} de plus`);
    return [{ poids: Math.max(POIDS_VIE.coucher * heures, -echange), regret: true, variantes: v }];
  }

  const vus = couches.length > 0 ? couches : dormeurs;
  const qui = liste(vus.map((d) => d.qui));
  const d = vus[0]!;
  const deJour = d.debut >= 9 && d.debut < 18;
  const finDeNuit = genes.every((g) => g.fin);
  // Couché depuis peu : la machine empêche de dormir. Sinon, elle réveille.
  const depuisPeu = vus.every((x) => (h - x.debut + 24) % 24 < 3);
  const a = finDeNuit ? `a réveillé ${qui} un peu avant l'heure`
    : sieste(d) ? `a gâché la sieste ${de(d.qui)}`
    : deJour && h !== d.debut ? `a réveillé ${d.qui}, qui dort le jour`
      : depuisPeu ? `a empêché ${qui} de dormir` : `a réveillé ${qui}`;
  const court = a.replace(', qui dort le jour', '');
  const poids = POIDS_VIE.reveil * heures;
  const autant = Math.abs(echange) < 0.5 ? 'autant' : 'presque autant';
  const v: string[] = [];
  if (!calmeH) v.push(`À ${H}, ta machine ${a}`);
  else if (finDeNuit && echange >= EUROS_MIN) {
    v.push(`À ${H}, ta machine ${a}, moins gênant qu'en pleine nuit, pour ${euros(echange)} de plus qu'à ${C} sur tout ${toute}`,
      `Ta machine à ${H} t'a fait gagner ${euros(echange)} de plus qu'à ${C}, mais elle ${a}`);
  }
  else if (echange >= EUROS_MIN) {
    v.push(`À ${H}, ta machine ${court}, pour ${echange < 20 ? 'seulement ' : ''}${euros(echange)} de plus qu'à ${C} sur tout ${toute}`,
      `Ta machine à ${H} t'a fait gagner ${euros(echange)} de plus qu'à ${C}, mais elle ${court}`,
      `Tu as gagné ${euros(echange)} en lançant ta machine à ${H} plutôt qu'à ${C}, mais elle ${a}`);
  } else if (echange > -EUROS_MIN) {
    v.push(`À ${H}, ta machine ${court} pour rien : à ${C}, tu gagnais ${autant}, sans gêner personne`,
      `Ta machine à ${H} ${a}, et ne t'a presque rien rapporté de plus qu'à ${C}`);
  } else {
    v.push(`À ${H}, ta machine ${court} pour rien : à ${C}, personne ne dort, et tu aurais eu ${euros(echange)} de plus ${cet}`,
      `À ${H}, ta machine ${a} : à ${C}, tu aurais eu ${euros(echange)} de plus ${cet}${deJour ? '' : ', et personne n\'aurait rien entendu'}`,
      `Lancer ta machine à ${H} ${court} : à ${C}, c'était plus calme, et ${euros(echange)} de mieux ${cet}`);
    if (deJour) v.unshift(v.splice(1, 1)[0]!);
  }
  return [{ poids: Math.max(poids, -echange), regret: true, variantes: v }];
}

function causesDouches(b: BilanSansPhrase, m: Monde): Cause[] {
  const ratees = b.douches.filter((d) => d.eau !== 'chaude');
  if (ratees.length === 0) return [];
  const d = ratees.reduce((x, y) => (RANG_EAU[y.eau] < RANG_EAU[x.eau] ? y : x));
  const h = m.heures.ballon, H = direHeure(h), D = direHeure(d.heure);
  const cet = cette(m.saison);
  const eau = d.eau === 'froide' ? 'froide' : 'tiède';
  const lavage = d.bain ? `Bain ${d.eau === 'froide' ? 'froid' : 'tiède'}` : `Douche ${eau}`;
  const chaud = meilleureHeure(m, 'ballon', (x) => douchesDuJour(m.f.id, m.saison, x).every((e) => e.eau === 'chaude'));
  const echange = chaud ? m.essai().gain - chaud.gain : 0;
  const C = chaud ? direHeure(chaud.h) : '';
  const auto = m.automatique;
  const v: string[] = [];
  if (chaud && echange >= EUROS_MIN) {
    v.push(`${lavage} pour ${d.qui} à ${D} : c'est le prix des ${euros(echange)} gagnés en chauffant l'eau à ${H} plutôt qu'à ${C}`,
      auto ? `Ton pilotage a chauffé l'eau à ${H} : ${euros(echange)} de mieux qu'à ${C}, mais ${d.qui} a eu l'eau ${eau} à ${D}`
        : `Ton chauffe-eau à ${H} t'a rapporté ${euros(echange)} de plus qu'à ${C}, mais ${d.qui} a eu l'eau ${eau} à ${D}`,
      `Chauffer l'eau à ${H} plutôt qu'à ${C} économise ${euros(echange)} ${cet}, mais à ${D}, ${d.qui} n'a plus assez d'eau chaude`);
  } else if (chaud && echange > -EUROS_MIN) {
    v.push(`${d.qui} a eu l'eau ${eau} à ${D} pour rien : en chauffant à ${C}, chacun avait de l'eau chaude, presque au même prix`);
  } else if (chaud) {
    v.push(`${d.qui} a eu l'eau ${eau} à ${D} : en chauffant à ${C}, chacun avait de l'eau chaude, et tu gagnais ${euros(echange)} de plus ${cet}`);
  }
  v.push(`${lavage} pour ${d.qui} à ${D} : ton ballon a chauffé à ${H}, et les autres avaient déjà pris l'eau chaude`);
  // La dernière variante n'est vraie que si quelqu'un est passé entre la chauffe et cette douche.
  const depuis = (x: Heure): number => (x - h + 24) % 24;
  if (!b.douches.some((x) => x !== d && depuis(x.heure) < depuis(d.heure))) v.pop();
  if (v.length === 0) v.push(`${lavage} pour ${d.qui} à ${D} : ton ballon n'avait plus assez d'eau chaude`);
  const poids = POIDS_VIE[d.eau === 'froide' ? 'froide' : 'tiede'];
  return [{ poids: Math.max(poids, -echange), regret: !auto, variantes: v }];
}

/** Une famille fatiguée consomme plus, une famille en forme fait attention. */
function causesMoral(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const etat = humeur(avant.moral);
  if (etat === 'bien') return [];
  const cet = cette(b.saison);
  const cout = m.essai({ soir: effetEvenement(avant, b.choix.evenement ?? '').facteurConsoSoir }).gain - m.essai().gain;
  if (etat === 'forme') {
    if (-cout < 1) return [];
    return [{ poids: 5, limite: { famille: /famille est en forme/, max: 3 }, variantes: [
      `Ta famille est en forme et fait attention le soir : ${euros(cout)} de courant en moins ${cet}`,
      `Bien dormir, ça paie : ta famille est en forme, et le soir elle évite ${euros(cout)} de courant ${cet}`,
    ] }];
  }
  const qui = etat === 'bout' ? 'Ta famille est à bout' : 'Ta famille est fatiguée';
  if (cout < 1) return [];
  return [{ poids: cout * 1.5, limite: { famille: /famille est (à bout|fatiguée)/, max: 8 }, variantes: [
    `${qui} : elle se console avec le four, les écrans et le petit chauffage, soit ${euros(cout)} de courant en plus`,
    `${qui} et consomme plus le soir : ${euros(cout)} de courant en plus ${cet}`,
  ] }];
}

// ---------------------------------------------------------------- le pilotage

function causesPilotage(b: BilanSansPhrase, m: Monde): Cause[] {
  const causes: Cause[] = [...causesDouches(b, m)];
  const cet = cette(b.saison);
  const { heures, presents } = m;
  const demandees = b.choix.appareils;

  // Déplacement réel, avec ce qu'il rapporte. Deux fois par partie, pas plus.
  const deplaces = presents.filter((a) => heures[a] !== demandees[a]);
  const mieux = m.essai().gain - m.essai({ heures: demandees }).gain;
  if (deplaces.length > 0 && mieux >= EUROS_MIN) {
    const seuls = deplaces.map((a) => ({ a, gain: m.essai().gain - m.essai({ heures: { [a]: demandees[a] } }).gain })).sort((x, y) => y.gain - x.gain);
    const { a, gain } = seuls[0]!;
    const v = [`Ton pilotage a choisi de meilleures heures pour tes appareils : ${euros(mieux)} de mieux ${cet}`];
    if (gain >= EUROS_MIN) v.unshift(`Ton pilotage a lancé ${NOM[a].objet} à ${direHeure(heures[a])} plutôt qu'à ${direHeure(demandees[a])} : ${euros(gain)} de mieux ${cet}`);
    causes.push({ poids: mieux, limite: { famille: /pilotage a (lancé|choisi de meilleures)/, max: 2 }, variantes: v });
  }
  if (b.meteo !== b.meteoPrevue) {
    causes.push({ poids: 20, limite: { famille: /météo s'est trompée/, max: 2 },
      variantes: ['La météo s\'est trompée, mais ton pilotage a choisi l\'heure de tes appareils selon le vrai soleil'] });
  }
  const auSoleil = presents.filter((a) => m.partSoleil(a, heures[a]) >= 0.5);
  const enCreuses = presents.filter((a) => !auSoleil.includes(a) && m.creuses(a, heures[a]) === m.duree(a));
  const noms = (l: Appareil[]): string => liste(l.map((a) => NOM[a].objet));
  if (auSoleil.length > 0) {
    causes.push({ poids: 12, limite: { famille: /pilotage a (gardé|profité)/, max: 4 }, variantes: [
      `Ton pilotage a profité du soleil pour ${noms(auSoleil)}`,
      `Ton pilotage a gardé ${noms(auSoleil)} pour le moment où ton soleil était là, à ${direHeure(heures[auSoleil[0]!])}`,
    ].slice(0, auSoleil.every((a) => heures[a] === heures[auSoleil[0]!]) ? 2 : 1) });
  }
  if (enCreuses.length > 0) {
    causes.push({ poids: 10, limite: { famille: /pilotage a (attendu|rangé)/, max: 4 }, variantes: enCreuses.length === 1
      ? [`Ton pilotage a attendu les heures creuses, à ${direHeure(heures[enCreuses[0]!])}, pour ${noms(enCreuses)}`]
      : [`Ton pilotage a rangé ${noms(enCreuses)} dans les heures creuses, à ${centimes(m.prix.creux)} le kWh`] });
  }
  causes.push({ poids: 4, limite: { famille: /pilotage, /, max: 4 }, variantes: [
    `Le programme de ton pilotage, ${cet} : ${liste(presents.map((a) => `${NOM[a].court} à ${direHeure(heures[a])}`))}`] });
  return causes;
}

// ---------------------------------------------------------------- la batterie

function causesBatterie(b: BilanSansPhrase, m: Monde): Cause[] {
  const cap = m.capacite;
  if (cap < SEUIL) return [];
  const causes: Cause[] = [];
  const j = b.jour;
  const cet = cette(b.saison), jours = JOURS[b.saison];
  const { plein, vente } = m.prix;
  const midi = flux(b, 'midi'), soir = flux(b, 'soir');

  if (b.choix.batterie === 'vendre') {
    const manque = m.essai({ mode: 'garder' }).gain - m.essai().gain;
    if (manque >= EUROS_MIN && midi.panneauxVersReseau >= SEUIL && soir.reseauVersMaison >= SEUIL) {
      causes.push({ poids: manque, regret: true, variantes: [
        `Tu as vendu ton soleil ${centimes(vente)} le kWh et racheté du courant à ${centimes(plein)} le soir : ta batterie pouvait t'aider`,
        `Ta batterie n'a pas servi : garder le soleil de la journée pour le soir t'aurait rapporté ${euros(manque)} de plus ${cet}`,
        'Ta batterie est restée vide : ton soleil a été vendu presque rien, puis tu as acheté du courant le soir',
      ] });
    }
    return causes;
  }

  const apport = m.essai().gain - m.essai({ mode: 'vendre' }).gain;
  if (apport >= EUROS_MIN && soir.batterieVersMaison >= SEUIL && midi.panneauxVersBatterie >= SEUIL) {
    causes.push({ poids: apport * PART_BON_CHOIX, variantes: [
      `Ta batterie a gardé du soleil pour le soir : ${kwh(soir.batterieVersMaison)} de moins à acheter chaque jour au prix fort`,
      `Mettre ton soleil en batterie a payé : ${euros(apport)} de mieux que de le vendre ${cet}`,
      `Le soleil de midi a servi le soir grâce à ta batterie, à l'heure où le courant coûte ${centimes(plein)} le kWh`,
    ] });
  }

  const usage = j.stockee / cap;
  const stocke = j.stockee < 0.05 ? "n'a presque rien stocké" : `n'a stocké que ${kwh(j.stockee)}`;
  const inutilise = cap * Math.max(0, 0.8 - usage) * (plein - vente) * jours;
  if (b.saison === 'hiver' && usage < 0.35 && j.vendue < SEUIL) {
    causes.push({ poids: inutilise * PART_BON_CHOIX, limite: { famille: /n'a stocké que|presque rien pour ta batterie|pas l'été pour l'hiver|presque rien stocké/, max: 5 }, variantes: [
      'Ta batterie s\'est peu remplie : elle garde le midi pour le soir, pas l\'été pour l\'hiver',
      ...(b.flux.reduce((n, f) => n + f.panneauxVersMaison, 0) >= j.produite * 0.65
        ? ['En hiver, ta maison utilise presque tout le soleil aussitôt : il ne reste presque rien pour ta batterie'] : []),
      `Peu de soleil à mettre de côté en hiver : ta batterie ${stocke} par jour`,
    ] });
  }
  if (b.saison === 'ete' && cap >= 2.5 && usage < 0.6) {
    causes.push({ poids: inutilise * PART_BON_CHOIX, limite: { famille: /trop grande pour l'instant|le reste ne sert pas|n'a presque rien stocké/, max: 5 }, variantes: [
      usage < 0.05
        ? 'Même en été, ta batterie n\'a presque rien stocké : il lui faut plus de soleil en trop'
        : `Même en été, ta batterie n'a servi qu'à ${Math.round(usage * 100)} % : elle est trop grande pour l'instant`,
      `Ta batterie peut garder ${kwh(cap)}, mais elle ${stocke} par jour : le reste ne sert pas`,
    ] });
  }
  // En mode « garder », du soleil n'est vendu que si la batterie est pleine à ce moment-là.
  if (midi.panneauxVersReseau >= SEUIL && j.stockee >= SEUIL) {
    causes.push({ poids: Math.min(midi.panneauxVersReseau, j.achetee) * (m.prix.creux - vente) * jours * PART_BON_CHOIX, variantes: [
      `Ta batterie était pleine en journée : le reste du soleil est parti au réseau pour ${centimes(vente)} le kWh`,
      `Batterie pleine : ${kwh(midi.panneauxVersReseau)} de soleil en trop vendus chaque après-midi, pour presque rien`,
    ] });
  }
  return causes;
}

// ---------------------------------------------------------------- la toile de fond : prix, saisons, soleil

function remarques(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const j = b.jour;
  const { plein, creux, vente } = m.prix;
  const jours = JOURS[b.saison];
  const cet = cette(b.saison);
  const causes: Cause[] = [];
  const ajouter = (parJour: number, ...variantes: string[]) => { causes.push({ poids: 0.1 + parJour * jours * PART_REMARQUE, variantes }); };

  if (j.vendue >= SEUIL && j.achetee >= SEUIL && vente < creux) {
    // La leçon la plus utile du jeu : elle passe devant les autres remarques, deux fois au plus.
    causes.push({ poids: 0.1 + Math.min(j.vendue, j.achetee) * (creux - vente) * jours * POIDS_LECON, limite: { famille: /tiliser ton soleil/, max: 2 }, variantes: [
      `Un kWh vendu te rapporte ${centimes(vente)}, un kWh acheté te coûte au moins ${centimes(creux)} : mieux vaut utiliser ton soleil`,
      `Utiliser ton soleil rapporte plus que le vendre : ${kwh(j.vendue)} vendus par jour, et seulement ${euros(Math.max(1, b.recetteVente))} ${cet}`,
    ] });
  }
  if (b.recetteVente >= 1 && Math.round(b.recetteVente) < Math.round(b.fraisVente)) {
    causes.push({ poids: 14, limite: { famille: /contrat de vente/, max: 3 }, variantes: [
      `Tu as vendu pour ${euros(b.recetteVente)} de soleil ${cet}, mais le contrat de vente coûte ${euros(b.fraisVente)}`,
      `Vendre un peu ne paie pas : ${euros(b.recetteVente)} de soleil vendu ${cet}, pour ${euros(b.fraisVente)} de contrat de vente`,
    ] });
  }
  if (j.solaireUtilisee >= SEUIL) {
    const valeur = j.solaireUtilisee * creux;
    ajouter(valeur, `Ta maison a utilisé ${kwh(j.solaireUtilisee)} de ton soleil par jour : autant de courant que tu n'as pas acheté`);
    ajouter(valeur * 0.9, b.saison === 'hiver' && part(j) < 50
      ? `Le soleil d'hiver a couvert ${part(j)} % de tes besoins, et tu as acheté le reste`
      : `Ton soleil a couvert ${part(j)} % des besoins de ta maison`);
  }
  if (b.gain >= 1) ajouter(b.gain / jours, `Sans ton installation, ${cet} t'aurait coûté ${euros(b.gain)} de plus`);
  if (b.factureSansPanneaux - b.factureReseau >= 5) {
    ajouter((0.8 * (b.factureSansPanneaux - b.factureReseau)) / jours,
      `Tu as acheté pour ${euros(b.factureReseau)} de courant ${cet} : sans panneaux, il en aurait fallu pour ${euros(b.factureSansPanneaux)}`);
  }

  const passe = avant.historique.at(-1);
  if (b.saison === 'hiver' && passe?.saison === 'ete' && !b.choix.achats.length && passe.jour.produite > j.produite * 1.3) {
    ajouter(j.solaireUtilisee * creux, `L'hiver, tes panneaux ont produit ${kwh(j.produite)} par jour, contre ${kwh(passe.jour.produite)} l'été dernier`);
  }
  if (b.saison === 'ete' && passe?.saison === 'hiver' && !b.choix.achats.length && j.produite > passe.jour.produite * 1.3) {
    ajouter(j.solaireUtilisee * creux * 0.8, `L'été, tes panneaux ont produit ${kwh(j.produite)} par jour, contre ${kwh(passe.jour.produite)} l'hiver dernier`);
  }

  // Les heures creuses : quand, combien, et si elles ont bougé.
  const autres = m.f.heuresCreuses[b.saison === 'ete' ? 'hiver' : 'ete'];
  if (direPlages(autres) !== direPlages(m.plages) && b.tour > 0) {
    causes.push({ poids: 5, limite: { famille: /changent de place/, max: 3 }, variantes: [
      `Tes heures creuses changent de place avec la saison : ${cet}, elles vont ${direPlages(m.plages)}`] });
  }
  ajouter(0, `Tes heures creuses, ${cet}, vont ${direPlages(m.plages)} : ${centimes(creux)} le kWh au lieu de ${centimes(plein)}`);
  const achatCreux = b.flux.reduce((n, f) => n + f.achatCreux, 0);
  if (j.achetee >= SEUIL && achatCreux >= SEUIL) {
    ajouter(achatCreux * (plein - creux), `Sur 100 kWh achetés ${cet}, tu en as pris ${Math.round((100 * achatCreux) / j.achetee)} en heures creuses, là où le courant est moins cher`);
  }
  ajouter(0, j.produite < SEUIL
    ? `Tes panneaux n'ont presque rien produit : tu as acheté ${kwh(j.achetee)} par jour`
    : `Tes panneaux ont produit ${kwh(j.produite)} par jour ${cet}, et ta maison en a consommé ${kwh(j.consommee)}`);
  return causes;
}
