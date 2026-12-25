// UNE phrase par bilan, tirée des choix du joueur.
// Le poids d'une cause est en euros : la même journée est recalculée avec un autre choix, et on compare.
// Une phrase n'est proposée que si les flux (kWh) la prouvent.
import type { Achat, Appareil, Bilan, Choix, Creneau, Etat, FluxPeriode, Meteo, ModeBatterie, Periode } from './types';
import { effetEvenement } from '../evenements/index';
import { compterEuros, factureReference, type Prix } from './economie';
import { consommationDuJour, PERIODE_DU_CRENEAU, simulerJournee, type ParPeriode } from './energie';
import { facteurFamille, humeur, penible } from './famille';
import { EFFET_METEO, JOURS_PAR_TOUR, PAS_BATTERIE } from './hypotheses';

type BilanSansPhrase = Omit<Bilan, 'phrase'>;
type Heures = Choix['appareils'];
interface Cause {
  /** € du semestre */
  poids: number;
  variantes: string[];
  /** Un choix qui a coûté de l'argent : jamais écarté au profit d'une remarque mineure. */
  regret?: boolean;
  /** Au plus `max` phrases de cette famille par partie. */
  limite?: { famille: RegExp; max: number };
}

export const LONGUEUR_MAX = 130;
/** En dessous, un flux (kWh par jour) est trop petit pour qu'on en parle. */
const SEUIL = 0.2;
/** Un bon choix compte moins qu'un choix à améliorer, une remarque générale encore moins. */
const PART_BON_CHOIX = 0.25;
const PART_REMARQUE = 0.05;
/** Un événement vient d'être tranché par le joueur : on en parle, sauf si autre chose a coûté nettement plus. */
const POIDS_EVENEMENT = 15;
const RANG: Record<Meteo, number> = { gris: 0, nuages: 1, soleil: 2 };
const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];
const CRENEAUX: readonly Creneau[] = ['soir', 'midi', 'matin'];
const QUAND: Record<Creneau, string> = { matin: 'le matin', midi: 'à midi', soir: 'la nuit' };
const NOM: Record<Appareil, { sujet: string; objet: string; court: string; fait: string }> = {
  machine: { sujet: 'Ta machine', objet: 'ta machine', court: 'machine', fait: 'a tourné' },
  ballon: { sujet: 'Ton chauffe-eau', objet: 'ton chauffe-eau', court: 'chauffe-eau', fait: 'a chauffé' },
  voiture: { sujet: 'Ta voiture', objet: 'ta voiture', court: 'voiture', fait: "s'est rechargée" },
};
const ACHAT: Record<Achat, { sujet: string; coute: string; replonge: string; travail: string }> = {
  panneau: { sujet: 'Tes nouveaux panneaux', coute: 'coûtent', replonge: 'te replongent', travail: 'leur' },
  batterie: { sujet: 'Ta nouvelle batterie', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
  pilotage: { sujet: 'Ton pilotage automatique', coute: 'coûte', replonge: 'te replonge', travail: 'son' },
};

const euros = (x: number): string => `${Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+$)/g, '\u202f')} €`;
const kwh = (x: number): string => `${(Math.round(x * 10) / 10).toString().replace('.', ',')} kWh`;
const centimes = (prix: number): string => {
  const c = Math.round(prix * 100);
  return c < 1 ? "moins d'un centime" : c === 1 ? '1 centime' : `${c} centimes`;
};
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function phraseDuBilan(b: BilanSansPhrase, avant: Etat): string {
  const m = creerMonde(b, avant);
  const passees = avant.historique.map(empreinteDuBilan);
  return choisir(causesMajeures(b, avant, m), b.annee, passees)
    ?? choisir(premiersTours(b, avant, m), b.annee, passees)
    ?? choisir([...causesEvenement(b, avant, m), ...causesDuJour(b, avant, m)], b.annee, passees)
    ?? finir(`Ta maison a acheté ${kwh(b.jour.achetee)} par jour au réseau`);
}

/** La cause la plus lourde en euros, sauf si elle vient d'être dite et qu'une autre compte aussi. */
function choisir(causes: Cause[], annee: number, passees: string[]): string | null {
  const triees = causes
    .map((c) => {
      const variantes = c.variantes.map(finir).filter((v) => v.length <= LONGUEUR_MAX);
      if (c.limite && passees.filter((p) => c.limite!.famille.test(p)).length >= c.limite.max) return { ...c, variantes: [] };
      const empreintes = variantes.map(empreinte);
      const dites = c.regret ? 0 : passees.filter((p) => empreintes.includes(p)).length;
      return { ...c, variantes, poids: c.poids / (1 + dites / 2) };
    })
    .filter((c) => c.poids > 0 && c.variantes.length > 0)
    .sort((x, y) => y.poids - x.poids);
  const premiere = triees[0];
  if (!premiere) return null;
  const plancher = premiere.poids * (premiere.regret ? 0.4 : 0.05);
  let ancienne = { texte: premiere.variantes[0]!, vue: Infinity };
  for (const c of triees) {
    if (c.poids < plancher) break;
    for (let i = 0; i < c.variantes.length; i++) {
      const texte = c.variantes[(annee - 1 + i) % c.variantes.length]!;
      const vue = passees.lastIndexOf(empreinte(texte));
      if (vue < passees.length - 4 || vue < 0) return texte;
      if (vue < ancienne.vue) ancienne = { texte, vue };
    }
  }
  return ancienne.texte; // tout a été dit récemment : on reprend la plus ancienne
}

const empreinte = (s: string): string => (s ?? '').replace(/[\d\u202f,]+/g, '#');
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

interface Variation { heures?: Heures; mode?: ModeBatterie; soir?: number; soleil?: number }
interface Monde {
  capacite: number;
  prix: Prix;
  /** Heures réelles des appareils (celles du pilotage s'il y en a un). null : introuvables dans les flux. */
  heures: Heures | null;
  automatique: boolean;
  facteurSoir: number;
  /** Gain du semestre si un choix avait été différent. */
  gain(v?: Variation): number;
  avecHeure(a: Appareil[], c: Creneau): Heures;
}

function creerMonde(b: BilanSansPhrase, avant: Etat): Monde {
  const effet = effetEvenement(avant, b.choix.evenement ?? '');
  const facteurSoir = effet.facteurConsoSoir * facteurFamille(avant.moral);
  const prix: Prix = {
    plein: avant.prixPlein * (1 + effet.hausseprix), creux: avant.prixCreux * (1 + effet.hausseprix), vente: avant.prixVente,
  };
  const capacite = (effet.batterieRemplacee ? avant.batterieNeuve : avant.batterie * effet.facteurBatterie)
    + (b.choix.achat === 'batterie' ? PAS_BATTERIE : 0);
  const automatique = avant.pilotage || b.choix.achat === 'pilotage';
  const heures = automatique ? heuresReelles(b, avant.voiture, facteurSoir) : b.choix.appareils;
  const reelles = heures ?? b.choix.appareils;
  const reference = factureReference(b.saison, avant.voiture, prix);
  return {
    capacite, prix, heures, automatique, facteurSoir,
    gain(v = {}) {
      const conso = consommationDuJour(b.saison, v.heures ?? reelles, avant.voiture, v.soir ?? facteurSoir);
      const production = Object.fromEntries(b.flux.map((f) => [f.periode, f.production * (v.soleil ?? 1)])) as ParPeriode;
      return compterEuros(simulerJournee(production, conso, capacite, v.mode ?? b.choix.batterie), reference, prix).gain;
    },
    avecHeure(apps, c) {
      const h = { ...reelles };
      for (const a of apps) h[a] = c;
      return h;
    },
  };
}

/** Avec le pilotage, l'heure demandée n'est plus l'heure réelle : on la retrouve dans la consommation. */
function heuresReelles(b: BilanSansPhrase, voiture: boolean, soir: number): Heures | null {
  for (const machine of CRENEAUX) for (const ballon of CRENEAUX) for (const v of voiture ? CRENEAUX : [b.choix.appareils.voiture]) {
    const h = { machine, ballon, voiture: v };
    const c = consommationDuJour(b.saison, h, voiture, soir);
    if (b.flux.every((f) => Math.abs(f.consommation - c[f.periode]) < 1e-6)) return h;
  }
  return null;
}

// ---------------------------------------------------------------- ce qui passe avant la journée

/** Passage au vert, achat, grosse réparation. */
function causesMajeures(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  if (b.passageAuVert && b.compteApres >= 0) {
    const chezToi = b.gain - b.recetteVente;
    const v = ['Te voilà dans le vert : ton installation a remboursé tout ce qu\'elle t\'a coûté'];
    if (chezToi > b.recetteVente && b.recetteVente >= 1) {
      v.unshift(`Te voilà dans le vert, surtout grâce au soleil utilisé chez toi : ${euros(chezToi)} en six mois, contre ${euros(b.recetteVente)} de vente`);
    }
    return [{ poids: 1, variantes: v }];
  }

  const causes: Cause[] = [];
  const coutEvenement = Math.min(b.depense, coutOption(avant, b.choix.evenement));
  const coutAchat = b.choix.achat ? b.depense - coutEvenement : 0;
  if (b.choix.achat && coutAchat >= 1) causes.push({ poids: coutAchat, variantes: phrasesAchat(b, b.choix.achat, coutAchat, m) });

  const prix = euros(coutEvenement);
  if (b.choix.evenement === 'panne-reparer' && coutEvenement >= 1) {
    causes.push({ poids: coutEvenement, variantes: [
      `Onduleur remplacé pour ${prix} : tes panneaux produisent de nouveau normalement, ${kwh(b.jour.produite)} par jour`] });
  }
  if (b.choix.evenement === 'batterie-remplacer' && coutEvenement >= 1) {
    const reste = 20 - b.annee;
    causes.push({ poids: coutEvenement, variantes: [
      // Même si TOUT le gain venait de la batterie, le compte n'y serait pas.
      (2 * reste + 1) * b.gain < coutEvenement
        ? `Batterie remplacée pour ${prix} : si près de la fin, elle n'aura sans doute pas le temps de rembourser ce prix`
        : `Batterie remplacée pour ${prix} : il te reste ${reste} an${reste > 1 ? 's' : ''} pour qu'elle rembourse ce prix`] });
  }
  return causes;
}

function phrasesAchat(b: BilanSansPhrase, achat: Achat, cout: number, m: Monde): string[] {
  const { sujet, coute, replonge, travail } = ACHAT[achat];
  const prix = euros(cout);
  const debut = b.compteAvant >= 0 && b.compteApres < 0 ? `${sujet} ${replonge} dans le rouge (${prix})` : `${sujet} ${coute} ${prix}`;
  // Un achat qui n'a pas travaillé, ou mal : c'est l'explication la plus utile.
  if (achat === 'batterie' && b.jour.stockee < 0.05) {
    if (b.choix.batterie === 'vendre' && b.jour.vendue >= SEUIL) return [`${debut} et n'a pas encore servi : tu as choisi de vendre ton soleil`, `${debut}, mais tu vends ton soleil : elle n'a pas encore servi`];
    if (b.choix.batterie !== 'vendre') return [`${debut} et n'a presque rien stocké : ta maison n'avait pas de soleil en trop`, `${debut}, mais sans soleil en trop, elle n'a presque rien à stocker`];
  }
  if (achat === 'panneau' && b.jour.vendue > b.jour.produite * 0.4 && b.jour.vendue >= 1) {
    return [`${debut} : sur ${kwh(b.jour.produite)} produits par jour, ${kwh(b.jour.vendue)} sont vendus presque rien`];
  }
  if (achat === 'pilotage') {
    const mieux = b.gain - m.gain({ heures: b.choix.appareils });
    if (mieux >= 1 && m.heures) return [`${debut}, mais il a déjà choisi de meilleures heures : ${euros(mieux)} de mieux en six mois`];
  }
  if (b.compteApres >= 0) return [`${debut}, et tu restes quand même dans le vert`];
  if (b.compteAvant >= 0) return [`${sujet} ${replonge} dans le rouge : ${prix} à rembourser avec les économies des prochaines années`];
  const v = [`${debut} : ton compte descend maintenant, et c'est ${travail} travail des prochaines années qui compte`];
  if (b.gain >= 1 && b.gain < cout) v.unshift(`${debut}, et ces six mois t'ont rapporté ${euros(b.gain)} : le remboursement prendra du temps`);
  return v;
}

const coutOption = (avant: Etat, id: string | null): number => Math.max(0, avant.evenement?.options.find((o) => o.id === id)?.cout ?? 0);

// ---------------------------------------------------------------- les événements

function causesEvenement(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const id = b.choix.evenement;
  if (!avant.evenement || !id) return [];
  /** Gain en plus (positif) ou en moins si le joueur avait pris l'autre option, hors prix de l'option. */
  const autre = (option: string): number => m.gain({ soir: effetEvenement(avant, option).facteurConsoSoir * facteurFamille(avant.moral) }) - m.gain();
  const cout = euros(coutOption(avant, id));
  const dire = (poids: number, ...variantes: string[]): Cause[] => [{ poids: Math.max(POIDS_EVENEMENT, poids), variantes }];
  const j = b.jour;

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
      return dire(plus, plus > film * 1.2
        ? `Hiver gris : isoler les fenêtres pour ${euros(film)} t'aurait évité environ ${euros(plus)} de courant le soir`
        : `Hiver gris : tes panneaux n'ont produit que ${kwh(j.produite)} par jour, le réseau a fourni presque tout le reste`);
    }
    case 'prix-veilles': {
      const evite = -autre('prix-laisser');
      return dire(evite, evite > coutOption(avant, id)
        ? `Le courant augmente : couper les veilles t'a coûté ${cout} et évité environ ${euros(evite)} d'achats`
        : `Le courant augmente : tes multiprises ont coûté ${cout}, pour environ ${euros(evite)} de courant évité ces six mois`);
    }
    case 'prix-laisser': {
      const plus = autre('prix-veilles');
      const prix = coutOption(avant, 'prix-veilles');
      return dire(plus, plus > prix * 1.2
        ? `Le courant augmente : couper les veilles pour ${euros(prix)} t'aurait évité environ ${euros(plus)} d'achats`
        : `Le courant augmente : tu en achètes encore ${kwh(j.achetee)} par jour, mais ton soleil t'évite le reste`);
    }
    case 'panne-attendre': {
      const perdu = m.gain({ soleil: 1 / effetEvenement(avant, id).facteurProduction }) - m.gain();
      return dire(perdu,
        `En panne, tes panneaux n'ont produit que ${kwh(j.produite)} par jour : attendre t'a fait perdre environ ${euros(perdu)}`,
        `Panne pas encore réparée : environ ${euros(perdu)} de soleil perdus ces six mois, à comparer au prix de la réparation`);
    }
    case 'batterie-menager':
      return dire(0, `Tu ménages ta batterie : elle garde ${kwh(m.capacite)} au lieu de ${kwh(avant.batterie)}, mais elle devrait tenir`);
    case 'batterie-garder':
      return dire(0, 'Tu continues à fond avec ta vieille batterie : rien ne change ces six mois, mais elle peut lâcher');
    case 'batterie-finir':
      return dire(0, `Ta batterie a lâché : elle ne peut plus garder que ${kwh(m.capacite)}, contre ${kwh(avant.batterieNeuve)} à neuf`);
    default:
      return dire(0, `${avant.evenement.titre} : ton soleil a couvert ${part(j)} % des besoins de ta maison`);
  }
}

const part = (j: Bilan['jour']): number => (j.consommee > 0 ? Math.round((100 * j.solaireUtilisee) / j.consommee) : 0);

// ---------------------------------------------------------------- les deux premiers tours : on apprend à jouer

function premiersTours(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  if (b.tour > 1 || m.automatique || avant.evenement) return [];
  const dire = (...variantes: string[]): Cause[] => [{ poids: 1, variantes }];
  const { machine, ballon } = b.choix.appareils;
  const midi = flux(b, 'midi'), soir = flux(b, 'soir'), matin = flux(b, 'matin');
  const ecart = (v: Variation): number => m.gain(v) - m.gain();

  if (b.tour === 0) {
    // Seule la machine est proposée : ne parler que d'elle (et de la batterie qui aide toute seule).
    const mieuxTard = machine === 'soir' ? 0 : ecart({ heures: m.avecHeure(['machine'], 'soir') });
    if (machine === 'midi' && mieuxTard >= 1 && midi.reseauVersMaison >= SEUIL) {
      return dire(`À midi, ton seul panneau n'a pas suffi : la nuit coûte ${euros(mieuxTard)} de moins, mais ta machine aurait réveillé la famille`);
    }
    if (machine === 'matin' && mieuxTard >= 1 && matin.reseauVersMaison >= SEUIL) {
      return dire(`Ta machine a tourné le matin, avant le gros du soleil : il a fallu acheter du courant au prix fort`);
    }
    if (machine === 'soir') {
      const economie = -ecart({ heures: m.avecHeure(['machine'], 'midi') });
      return dire(economie >= 1
        ? `Ta machine a tourné la nuit : ${euros(economie)} gagnés grâce au courant moins cher, mais la famille a mal dormi`
        : 'Ta machine a tourné la nuit : le courant était moins cher, mais la famille a mal dormi');
    }
    return [];
  }

  // Tour 2, l'hiver : le chauffe-eau et la batterie arrivent.
  const mieuxTard = ballon === 'soir' ? 0 : ecart({ heures: m.avecHeure(['ballon'], 'soir') });
  if (ballon === 'midi' && mieuxTard >= 1 && midi.reseauVersMaison >= SEUIL) {
    return dire(`En hiver, ton panneau est trop petit pour ton chauffe-eau à midi : la nuit, tu aurais eu ${euros(mieuxTard)} de plus`);
  }
  if (ballon === 'matin' && mieuxTard >= 1 && matin.reseauVersMaison >= SEUIL) {
    return dire(`Ton chauffe-eau a chauffé le matin, presque sans soleil et au prix fort : la nuit, tu aurais eu ${euros(mieuxTard)} de plus`);
  }
  const bienPlaces = ballon === 'soir' && ecart({ heures: m.avecHeure(['ballon'], 'midi') }) < 1;
  if (bienPlaces && b.jour.stockee < m.capacite * 0.5 && b.jour.vendue < SEUIL) {
    return dire(`Chauffe-eau la nuit, au tarif réduit : bon choix, car l'hiver ton panneau laisse très peu de soleil en trop`);
  }
  if (bienPlaces && b.choix.batterie !== 'vendre' && soir.batterieVersMaison >= SEUIL) {
    return dire('Chauffe-eau la nuit, au tarif réduit, et soleil de midi gardé dans la batterie : deux bons choix pour l\'hiver');
  }
  if (bienPlaces && b.choix.batterie === 'vendre' && b.jour.vendue >= SEUIL && soir.reseauVersMaison >= SEUIL) {
    return dire(`Bonne heure pour le chauffe-eau, mais ton soleil vendu ne rapporte que ${centimes(m.prix.vente)} le kWh : ta batterie l'aurait gardé pour le soir`);
  }
  return [];
}

// ---------------------------------------------------------------- la journée

function causesDuJour(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const causes: Cause[] = [];
  const actuel = m.gain();
  if (m.automatique) causes.push(...causesPilotage(b, avant, m, actuel));
  else causes.push(...causesAppareils(b, avant, m, actuel));
  causes.push(...causesFamille(b, avant, m, actuel), ...causesBatterie(b, m, actuel), ...remarques(b, avant, m));
  return causes;
}

/** Ce que la vie de la famille coûte ou rapporte. */
function causesFamille(b: BilanSansPhrase, avant: Etat, m: Monde, actuel: number): Cause[] {
  const causes: Cause[] = [];
  const etat = humeur(avant.moral);
  if (etat === 'fatigue' || etat === 'bout') {
    const cout = m.gain({ soir: effetEvenement(avant, b.choix.evenement ?? '').facteurConsoSoir }) - actuel;
    const qui = etat === 'bout' ? 'Ta famille est à bout' : 'Ta famille est fatiguée';
    if (cout >= 1) causes.push({ poids: cout * 1.5, limite: { famille: /Ta famille est (à bout|fatiguée)/, max: 8 }, variantes: [
      `${qui} : elle se console avec le four, les écrans et le petit chauffage, soit ${euros(cout)} de courant en plus`,
      `${qui} et consomme plus le soir : ${euros(cout)} de courant en plus en six mois`,
    ] });
  }
  if (!m.automatique && b.choix.appareils.machine === 'soir') {
    const economie = actuel - m.gain({ heures: m.avecHeure(['machine'], 'midi') });
    if (economie >= 1) causes.push({ poids: Math.max(6, economie), limite: { famille: /machine la nuit/, max: 6 }, variantes: [
      `Ta machine la nuit t'a fait gagner ${euros(economie)}, mais son bruit use la famille`,
      `Lancer ta machine la nuit rapporte ${euros(economie)} en six mois, et coûte du sommeil à tout le monde`,
    ] });
  }
  return causes;
}

function causesAppareils(b: BilanSansPhrase, avant: Etat, m: Monde, actuel: number): Cause[] {
  const causes: Cause[] = [];
  const presents = APPAREILS.filter((a) => a !== 'voiture' || avant.voiture);
  const ecartMeteo = RANG[b.meteo] - RANG[b.meteoPrevue];
  const matin = flux(b, 'matin'), midi = flux(b, 'midi'), nuit = flux(b, 'nuit');
  const surplusMidi = midi.production - midi.panneauxVersMaison;
  const conseils: { a: Appareil; de: Creneau; vers: Creneau }[] = [];

  for (const a of presents) {
    const de = b.choix.appareils[a];
    const gains = Object.fromEntries(CRENEAUX.map((c) => [c, c === de ? actuel : m.gain({ heures: m.avecHeure([a], c) })])) as Record<Creneau, number>;
    // Jamais de conseil qui gâcherait la vie de la famille.
    const vers = CRENEAUX.reduce((x, c) => (!penible(a, b.saison, c) && gains[c] > gains[x] + 1e-9 ? c : x), de);
    const manque = gains[vers] - actuel;
    if (vers !== de && manque >= 1) {
      conseils.push({ a, de, vers });
      causes.push({ poids: manque, regret: true, variantes: phrasesRegret(a, de, vers, manque) });
    } else {
      const variantes = penible(a, b.saison, de) ? [] : phrasesBonChoix(a, de, gains);
      causes.push({ poids: (actuel - Math.min(...Object.values(gains))) * PART_BON_CHOIX, variantes });
    }
  }

  // Plusieurs appareils mal placés au même moment : une seule cause, plus lourde.
  for (const de of ['midi', 'matin'] as const) {
    const groupe = conseils.filter((c) => c.de === de && c.vers === 'soir').map((c) => c.a);
    const achete = flux(b, PERIODE_DU_CRENEAU[de]).reseauVersMaison;
    if (groupe.length < 2 || achete < SEUIL) continue;
    const manque = m.gain({ heures: m.avecHeure(groupe, 'soir') }) - actuel;
    const noms = majuscule(liste(groupe.map((a) => NOM[a].court)));
    causes.push({ poids: manque, regret: true, variantes: [
      de === 'midi'
        ? `${noms} à midi, c'était trop pour ton soleil : tu as acheté ${kwh(achete)} par jour au prix fort`
        : `${noms} le matin, avant le gros du soleil : tu as acheté ${kwh(achete)} par jour au prix fort`,
      `${noms} ${QUAND[de]} sans assez de soleil : la nuit, tu aurais eu ${euros(manque)} de plus en six mois`,
    ] });
  }
  return causes;

  function phrasesRegret(a: Appareil, de: Creneau, vers: Creneau, manque: number): string[] {
    const { sujet, objet, fait } = NOM[a];
    const vendu = flux(b, PERIODE_DU_CRENEAU[vers]).panneauxVersReseau >= SEUIL;
    const plus = `${euros(manque)} de plus en six mois`;
    // Le choix aurait-il été bon avec la météo annoncée ?
    const soleil = EFFET_METEO[b.meteoPrevue] / EFFET_METEO[b.meteo];
    const bonSiPrevu = ecartMeteo !== 0 && m.gain({ soleil, heures: m.avecHeure([a], vers) }) - m.gain({ soleil }) < 1;

    if (de === 'soir') {
      if (!vendu || nuit.reseauVersMaison < SEUIL) return [];
      const moment = vers === 'midi' ? 'à midi' : 'le matin';
      if (ecartMeteo > 0 && bonSiPrevu) return [`Il a fait plus beau que prévu : ${moment}, tu as vendu du soleil que ${objet} aurait pu utiliser`];
      return [
        `${sujet} ${fait} la nuit : tu as acheté du courant alors que tu en avais vendu ${moment}`,
        `Tu as vendu du soleil ${moment}, puis acheté du courant la nuit pour ${objet}`,
        `Ton soleil en trop est parti au réseau : ${objet} ${moment} t'aurait rapporté ${plus}`,
      ];
    }
    const achete = de === 'midi' ? midi.reseauVersMaison : matin.reseauVersMaison;
    if (de === 'matin') {
      if (achete < SEUIL) return [];
      if (vers === 'midi') {
        return vendu
          ? [`${sujet} ${fait} le matin au prix fort, alors que tu avais du soleil en trop à midi`,
            `À midi, ton soleil en trop est parti au réseau : ${objet} aurait pu en profiter plutôt que le matin`]
          : [`${sujet} ${fait} le matin, avant le gros du soleil : à midi, tu aurais eu ${plus}`];
      }
      return [
        `${sujet} ${fait} le matin, au prix fort : la nuit, le courant du réseau coûte moins cher`,
        `Pas assez de soleil le matin pour ${objet} : la nuit, tu aurais eu ${plus}`,
      ];
    }
    if (vers === 'matin') return [];
    if (achete < SEUIL) {
      return m.capacite >= SEUIL && b.choix.batterie !== 'vendre'
        ? [`À midi, ${objet} a pris du soleil que ta batterie aurait gardé pour le soir, quand le courant est cher`] : [];
    }
    if (ecartMeteo < 0 && bonSiPrevu) return [`Le soleil a été plus timide que prévu : à midi, ${objet} a eu besoin du réseau, au prix fort`];
    return [
      `${sujet} ${fait} à midi sans assez de soleil : tu as acheté ${kwh(achete)} par jour au prix fort`,
      `Pas assez de soleil à midi pour ${objet} : la nuit, au tarif réduit, tu aurais eu ${plus}`,
    ];
  }

  function phrasesBonChoix(a: Appareil, de: Creneau, gains: Record<Creneau, number>): string[] {
    const { sujet, objet, fait } = NOM[a];
    const v: string[] = [];
    if (de === 'soir') {
      const mieux = gains.soir - gains.midi;
      if (mieux < 1) return [];
      const k = consommationDuJour(b.saison, { machine: 'soir', ballon: 'soir', voiture: 'soir', [a]: 'midi' }, avant.voiture).midi
        - consommationDuJour(b.saison, { machine: 'soir', ballon: 'soir', voiture: 'soir' }, avant.voiture).midi;
      if (surplusMidi < k) {
        v.push(`${sujet} ${fait} la nuit, à l'heure la moins chère : ton soleil de midi n'aurait pas suffi`,
          `Pas assez de soleil à midi pour ${objet} : attendre le tarif réduit, la nuit, était le bon choix`);
      }
      v.push(`Bonne heure pour ${objet} : la nuit, tu paies ${euros(mieux)} de moins qu'à midi sur six mois`);
    } else if (de === 'midi') {
      const mieux = gains.midi - gains.soir;
      if (mieux < 1 || midi.panneauxVersMaison < midi.consommation * 0.6) return [];
      v.push(`${sujet} ${fait} à midi, surtout au soleil : c'est du courant que tu n'as pas eu à acheter`,
        `Lancer ${objet} à midi a payé : ${euros(mieux)} de mieux que la nuit sur six mois`,
        `Ton soleil de midi a servi pour ${objet}, au lieu d'être vendu ${centimes(m.prix.vente)} le kWh`);
    } else if (matin.panneauxVersMaison >= matin.consommation * 0.6) {
      v.push(`${sujet} ${fait} le matin, surtout au soleil : c'est du courant que tu n'as pas eu à acheter`);
    }
    return v;
  }
}

function causesPilotage(b: BilanSansPhrase, avant: Etat, m: Monde, actuel: number): Cause[] {
  if (!m.heures) return [];
  const reelles = m.heures;
  const causes: Cause[] = [];
  const presents = APPAREILS.filter((a) => a !== 'voiture' || avant.voiture);
  const midi = flux(b, 'midi');

  // Déplacement réel, avec ce qu'il rapporte. Deux fois par partie, pas plus.
  const deplaces = presents.filter((a) => reelles[a] !== b.choix.appareils[a]);
  const mieux = actuel - m.gain({ heures: b.choix.appareils });
  if (deplaces.length > 0 && mieux >= 1) {
    const a = deplaces[deplaces.length - 1]!;
    causes.push({
      poids: mieux,
      limite: { famille: /pilotage a (lancé|choisi de meilleures)/, max: 2 },
      variantes: deplaces.length === 1
        ? [`Ton pilotage a lancé ${NOM[a].objet} ${QUAND[reelles[a]]} plutôt ${b.choix.appareils[a] === 'midi' ? "qu'à midi" : `que ${QUAND[b.choix.appareils[a]]}`} : ${euros(mieux)} de mieux en six mois`]
        : [`Ton pilotage a choisi de meilleures heures pour tes appareils : ${euros(mieux)} de mieux en six mois`],
    });
  }
  if (b.meteo !== b.meteoPrevue) {
    causes.push({ poids: 20, limite: { famille: /météo s'est trompée/, max: 2 },
      variantes: ['La météo s\'est trompée, mais ton pilotage a choisi l\'heure de tes appareils selon le vrai soleil'] });
  }
  const aMidi = presents.filter((a) => reelles[a] === 'midi');
  const groupe = liste(aMidi.map((a) => NOM[a].objet));
  if (aMidi.length > 0 && midi.panneauxVersMaison >= midi.consommation * 0.6) {
    causes.push({ poids: 12, limite: { famille: /pilotage a (gardé|profité)/, max: 4 },
      variantes: [`Ton pilotage a profité du soleil de midi pour ${groupe}`, `Ton pilotage a gardé ${groupe} pour midi, quand ton soleil était là`] });
  } else if (aMidi.length === 0 && presents.every((a) => a === 'machine' || reelles[a] === 'soir')) {
    causes.push({ poids: 12, limite: { famille: /pilotage a attendu/, max: 2 },
      variantes: ['Pas assez de soleil en trop : ton pilotage a attendu le tarif réduit, la nuit, pour tes appareils'] });
  }
  return causes;
}

function causesBatterie(b: BilanSansPhrase, m: Monde, actuel: number): Cause[] {
  const cap = m.capacite;
  if (cap < SEUIL) return [];
  const causes: Cause[] = [];
  const j = b.jour;
  const { plein, vente } = m.prix;
  const midi = flux(b, 'midi'), soir = flux(b, 'soir');

  if (b.choix.batterie === 'vendre') {
    const manque = m.gain({ mode: 'garder' }) - actuel;
    if (manque >= 1 && midi.panneauxVersReseau >= SEUIL && soir.reseauVersMaison >= SEUIL) {
      causes.push({ poids: manque, regret: true, variantes: [
        `Tu as vendu ton soleil ${centimes(vente)} le kWh et racheté du courant à ${centimes(plein)} le soir : ta batterie pouvait t'aider`,
        `Ta batterie n'a pas servi : garder le soleil de midi pour le soir t'aurait rapporté ${euros(manque)} de plus en six mois`,
        'Ta batterie est restée vide : ton soleil de midi a été vendu presque rien, puis tu as acheté du courant le soir',
      ] });
    }
    return causes;
  }

  const apport = actuel - m.gain({ mode: 'vendre' });
  if (apport >= 1 && soir.batterieVersMaison >= SEUIL && midi.panneauxVersBatterie >= SEUIL) {
    causes.push({ poids: apport * PART_BON_CHOIX, variantes: [
      `Ta batterie a gardé du soleil de midi pour le soir : ${kwh(soir.batterieVersMaison)} de moins à acheter chaque jour au prix fort`,
      `Mettre le soleil de midi en batterie a payé : ${euros(apport)} de mieux que de le vendre, sur six mois`,
      `Le soleil de midi a servi le soir grâce à ta batterie, à l'heure où le courant coûte ${centimes(plein)} le kWh`,
    ] });
  }

  const usage = j.stockee / cap;
  const stocke = j.stockee < 0.05 ? "n'a presque rien stocké" : `n'a stocké que ${kwh(j.stockee)}`;
  const inutilise = cap * Math.max(0, 0.8 - usage) * (plein - vente) * JOURS_PAR_TOUR;
  if (b.saison === 'hiver' && usage < 0.35 && j.vendue < SEUIL) {
    causes.push({ poids: inutilise * PART_BON_CHOIX, limite: { famille: /n'a stocké que|presque rien pour ta batterie|pas l'été pour l'hiver|presque rien stocké/, max: 5 }, variantes: [
      'En hiver, ta maison utilise presque tout le soleil aussitôt : il ne reste presque rien pour ta batterie',
      `Peu de soleil à mettre de côté en hiver : ta batterie ${stocke} par jour`,
      'Ta batterie s\'est peu remplie : elle garde le midi pour le soir, pas l\'été pour l\'hiver',
    ] });
  }
  if (b.saison === 'ete' && cap >= 2.5 && usage < 0.6) {
    causes.push({ poids: inutilise * PART_BON_CHOIX, limite: { famille: /de sa taille|le reste ne sert pas|n'a presque rien stocké/, max: 5 }, variantes: [
      usage < 0.05
        ? 'Même en été, ta batterie n\'a presque rien stocké : il lui faut plus de soleil en trop'
        : `Même en été, ta batterie n'a servi qu'à ${Math.round(usage * 100)} % de sa taille : elle est trop grande pour l'instant`,
      `Ta batterie peut garder ${kwh(cap)}, mais elle ${stocke} par jour : le reste ne sert pas`,
    ] });
  }
  // À midi, la batterie se remplit puis sert : son plein se lit avant ce qu'elle a donné.
  if (midi.stock + midi.batterieVersMaison >= cap * 0.95 && midi.panneauxVersReseau >= SEUIL && j.stockee >= SEUIL) {
    causes.push({ poids: Math.min(midi.panneauxVersReseau, j.achetee) * (m.prix.creux - vente) * JOURS_PAR_TOUR * PART_BON_CHOIX, variantes: [
      `Ta batterie était pleine à midi : le reste du soleil est parti au réseau pour ${centimes(vente)} le kWh`,
      `Batterie pleine à midi : ${kwh(midi.panneauxVersReseau)} de soleil en trop vendus chaque jour, pour presque rien`,
    ] });
  }
  return causes;
}

/** Toile de fond : les prix, les saisons, ce que le soleil a couvert. */
function remarques(b: BilanSansPhrase, avant: Etat, m: Monde): Cause[] {
  const j = b.jour;
  const { creux, vente } = m.prix;
  const causes: Cause[] = [];
  const ajouter = (parJour: number, ...variantes: string[]) => { causes.push({ poids: parJour * JOURS_PAR_TOUR * PART_REMARQUE, variantes }); };

  if (j.vendue >= SEUIL && j.achetee >= SEUIL && vente < creux) {
    ajouter(Math.min(j.vendue, j.achetee) * (creux - vente) * 2,
      `Un kWh vendu te rapporte ${centimes(vente)}, un kWh acheté te coûte au moins ${centimes(creux)} : mieux vaut utiliser ton soleil`,
      `Tu as vendu ${kwh(j.vendue)} par jour, pour seulement ${euros(Math.max(1, b.recetteVente))} en six mois`);
  }
  if (j.solaireUtilisee >= SEUIL) {
    const v = [`Ta maison a utilisé ${kwh(j.solaireUtilisee)} de ton soleil par jour : autant de courant que tu n'as pas acheté`];
    if (b.gain >= 1) v.push(`Sans ton installation, ces six mois t'auraient coûté ${euros(b.gain)} de plus`);
    v.push(b.saison === 'hiver' && part(j) < 50
      ? `Le soleil d'hiver a couvert ${part(j)} % de tes besoins, et tu as acheté le reste`
      : `Ton soleil a couvert ${part(j)} % des besoins de ta maison`);
    ajouter(j.solaireUtilisee * creux, ...v);
  }
  const ete = avant.historique.at(-1);
  if (b.saison === 'hiver' && ete?.saison === 'ete' && !b.choix.achat && ete.jour.produite > j.produite * 1.3) {
    ajouter(j.solaireUtilisee * creux, `L'hiver, tes panneaux ont produit ${kwh(j.produite)} par jour, contre ${kwh(ete.jour.produite)} l'été dernier`);
  }
  if (j.produite < SEUIL) causes.push({ poids: 0.001, variantes: [`Tes panneaux n'ont presque rien produit : tu as acheté ${kwh(j.achetee)} par jour`] });
  return causes;
}

const liste = (noms: string[]): string => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);

function flux(b: BilanSansPhrase, periode: Periode): FluxPeriode {
  return b.flux.find((f) => f.periode === periode)!;
}
