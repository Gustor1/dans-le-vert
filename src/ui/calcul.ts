// Page « Comment c'est calculé ». Prix, coûts et énergies viennent de DONNEES ; les règles des heures creuses, de REGLES.
import './calcul.css';
import { DONNEES, type Donnee } from '../donnees';
import { HYPOTHESES } from '../evenements/index';
import { FOYERS, LISTE_FOYERS, JOURS, PUISSANCE_MAX, SOLEIL, appareilDuFoyer, confort, dansPlages, direHeure, douchesDuJour, type Foyer } from '../moteur';
import { CONSO_SOIR } from '../moteur/famille';
import { ANNEE_VOITURE, DEPART, HAUSSE_SURPRISE, LIMITE_DETTE, PETITE_DEPENSE, SIMULTANEITE, SURUSURE_USAGE } from '../moteur/hypotheses';
import type { Plage, Saison } from '../moteur/types';

type Cle = keyof typeof DONNEES;

/** Textes officiels et pages qui ne donnent pas un chiffre du moteur. Toutes ouvertes en décembre 2026. */
const REGLES = {
  annexeCre: { nom: 'CRE, « Focus sur l’évolution du placement des heures creuses »', url: 'https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2025/250206_Annexe_CP_TURPE_7_HPHC.pdf', date: '2025-02-06', sert: 'règles, nombre de foyers, exemples d’horaires' },
  faqCre: { nom: 'CRE, questions et réponses sur les heures creuses', url: 'https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2025/250206_FAQ_HP-HC.pdf', date: '2025-02-06', sert: 'qui place les heures creuses, où les lire, le chauffe-eau' },
  heuresCreuses2026: { nom: 'photovoltaique.info, évolution des heures creuses au 1er décembre 2026', url: 'https://www.photovoltaique.info/fr/actualites/detail/heures-creuses-evolution-au-1er-decembre-2026/', date: '2026-12-01', sert: 'plages permises, fin prévue du changement' },
  courbes: { nom: 'CRE, construction des tarifs réglementés, profil RES1 d’Enedis', url: 'https://www.cre.fr/documents/open-data/construction-des-tarifs-reglementes-de-vente-delectricite.html', date: '2025', sert: 'à quelles heures une maison consomme' },
  bruit: { nom: 'Service-Public, bruits de voisinage', url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F612', date: '2025-10-24', sert: 'le tapage nocturne' },
  batterie: { nom: 'photovoltaique.info, les batteries', url: 'https://www.photovoltaique.info/fr/realiser-une-installation/choix-du-materiel/batteries-stockage-virtuel-et-autres-accesoires/les-batteries/', date: '2026-11-19', sert: 'l’avis sur leur rentabilité' },
} as const;
type Regle = keyof typeof REGLES;

const nombre = (n: number, max = 0, min = 0): string =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(n);
const eurosRonds = (n: number): string => `${nombre(n)}\u00a0€`;
const euros = (n: number): string => `${nombre(n, 2, 2)}\u00a0€`;
/** Prix d'un kWh en centimes, sans zéro inutile : 21,42 ou 1,1. */
const centimes = (n: number, max = 2): string => `${nombre(n * 100, max)}\u00a0centime${n * 100 >= 2 ? 's' : ''}`;
const pourcent = (n: number, max = 1): string => `${nombre(n * 100, max)}\u00a0%`;
const kwh = (n: number, max = 0): string => `${nombre(n, max)}\u00a0kWh`;
const ans = (n: number): string => `${nombre(n)}\u00a0ans`;
const parAn = (n: number): string => `${pourcent(n)} par an`;
const liste = (l: readonly string[]): string => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);

/** Nom courant et mise en forme de chaque donnée. Une clé oubliée bloque la compilation. */
const LIGNES: Record<Cle, { nom: string; valeur: (n: number) => string }> = {
  prixPlein: { nom: '1 kWh en heures pleines', valeur: centimes },
  prixCreux: { nom: '1 kWh en heures creuses', valeur: centimes },
  abonnement: { nom: 'L’abonnement, pour un an', valeur: euros },
  prixVente: { nom: '1 kWh vendu, hors taxes', valeur: centimes },
  fraisVente: { nom: 'Frais pour pouvoir vendre, par an', valeur: euros },
  haussePrix: { nom: 'Hausse du prix d’achat', valeur: parAn },
  indexationVente: { nom: 'Hausse du prix de vente', valeur: parAn },
  coutPose3: { nom: 'Une installation de 3 kWc, posée', valeur: (n) => eurosRonds(n) },
  coutPose6: { nom: 'Une installation de 6 kWc, posée', valeur: (n) => eurosRonds(n) },
  coutKit: { nom: 'Petit kit à poser soi-même, pour 1 kWc', valeur: eurosRonds },
  coutPanneaux: { nom: 'Panneaux posés, pour 1 kWc', valeur: eurosRonds },
  coutBatterie: { nom: 'Batterie posée, pour 1 kWh', valeur: eurosRonds },
  coutPilotage: { nom: 'Pilotage automatique posé', valeur: eurosRonds },
  coutOnduleur: { nom: 'Onduleur neuf, pour 1 kWc', valeur: eurosRonds },
  productionAnnuelle: { nom: 'Production de 1 kWc en un an', valeur: kwh },
  partEte: { nom: 'Part produite d’avril à octobre', valeur: pourcent },
  usurePanneaux: { nom: 'Usure des panneaux', valeur: parAn },
  viePanneaux: { nom: 'Durée de vie des panneaux', valeur: ans },
  provisionOnduleur: { nom: 'À mettre de côté pour l’onduleur, pour 1 kWc', valeur: eurosRonds },
  vieOnduleurMoyenne: { nom: 'Durée de vie moyenne de l’onduleur', valeur: ans },
  vieOnduleur: { nom: 'Durée de vie de l’onduleur', valeur: ans },
  vieBatterie: { nom: 'Durée de vie d’une batterie', valeur: ans },
  usureBatterie: { nom: 'Capacité perdue par une batterie', valeur: parAn },
  rendementBatterie: { nom: 'Énergie rendue par la batterie', valeur: pourcent },
  consommationAnnuelle: { nom: 'Client moyen, en un an', valeur: kwh },
  ballon: { nom: 'Chauffe-eau, en un an', valeur: kwh },
  puissanceBallon: { nom: 'Puissance du chauffe-eau', valeur: (n) => `${nombre(n, 1)}\u00a0kW` },
  machine: { nom: 'Lave-linge, lave-vaisselle et sèche-linge, en un an', valeur: kwh },
  voiture: { nom: 'Voiture électrique, en un an', valeur: kwh },
  coutThermo: { nom: 'Chauffe-eau thermodynamique, posé', valeur: eurosRonds },
  dureeThermo: { nom: 'Durée de vie d’un chauffe-eau thermodynamique', valeur: (n) => `${nombre(n)}\u00a0ans` },
  coutBallon: { nom: 'Chauffe-eau classique, posé', valeur: eurosRonds },
  copThermo: { nom: 'Courant du chauffe-eau thermodynamique', valeur: (n) => `${nombre(n)} fois moins` },
  coutVisite: { nom: 'Visite d’entretien', valeur: eurosRonds },
  franchise: { nom: 'Franchise d’assurance après la grêle', valeur: eurosRonds },
  pommeau: { nom: 'Pommeau de douche économe', valeur: eurosRonds },
  doucheLongue: { nom: 'Douche de 15 minutes', valeur: (n) => `${nombre(n)}\u00a0litres` },
  frigo: { nom: 'Vieux frigo, en un an', valeur: kwh },
  frigoNeuf: { nom: 'Frigo neuf courant, en un an', valeur: kwh },
  frigoSobre: { nom: 'Frigo neuf très sobre, en un an', valeur: kwh },
  piscine: { nom: 'Pompe d’une petite piscine, en un an', valeur: kwh },
  clim: { nom: 'Climatisation fixe, en un an', valeur: kwh },
  veloCent: { nom: 'Vélo électrique, pour 100 km', valeur: kwh },
  voitureCent: { nom: 'Voiture électrique, pour 100 km', valeur: kwh },
  elagage: { nom: 'Élagage d’un arbre', valeur: eurosRonds },
};
const GROUPES: { titre: string; cles: Cle[]; regles?: Regle[] }[] = [
  { titre: 'Les prix du courant', cles: ['prixPlein', 'prixCreux', 'abonnement', 'prixVente', 'fraisVente', 'haussePrix', 'indexationVente'] },
  { titre: 'Les règles et les habitudes', cles: [], regles: ['annexeCre', 'faqCre', 'heuresCreuses2026', 'courbes', 'bruit'] },
  { titre: 'Le prix du matériel', cles: ['coutKit', 'coutPose3', 'coutPose6', 'coutPanneaux', 'coutBatterie', 'coutPilotage', 'coutOnduleur', 'provisionOnduleur', 'coutVisite', 'coutThermo', 'dureeThermo', 'coutBallon', 'franchise', 'elagage', 'pommeau'], regles: ['batterie'] },
  { titre: 'Le soleil et l’usure', cles: ['productionAnnuelle', 'partEte', 'usurePanneaux', 'viePanneaux', 'vieOnduleur', 'vieOnduleurMoyenne', 'vieBatterie', 'usureBatterie', 'rendementBatterie'] },
  { titre: 'Ce que la maison consomme', cles: ['consommationAnnuelle', 'ballon', 'puissanceBallon', 'copThermo', 'doucheLongue', 'machine', 'voiture', 'frigo', 'frigoNeuf', 'frigoSobre', 'piscine', 'clim', 'veloCent', 'voitureCent'] },
];
/** Affichés pour situer, jamais lus par le calcul. */
const REPERES: ReadonlySet<Cle> = new Set<Cle>(['viePanneaux', 'vieOnduleur', 'vieBatterie', 'ballon', 'consommationAnnuelle']);
/** Leur précision est déjà dans les sections « Les prix » et « Les heures creuses ». */
const NOTE_DEJA_DITE: ReadonlySet<Cle> = new Set<Cle>(['prixCreux', 'abonnement', 'fraisVente']);

const LECTURES: Record<Donnee['lecture'], string> = {
  directe: 'Lu sur la page',
  extrait: 'Lu dans un extrait',
  hypothese: 'Choix du jeu',
};

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateLisible(date: string): string {
  const [annee, mois, jour] = date.split('-');
  const nomMois = mois ? MOIS[Number(mois) - 1] : undefined;
  if (!nomMois) return annee ?? date;
  if (!jour) return `${nomMois} ${annee}`;
  return `${Number(jour) === 1 ? '1er' : Number(jour)}\u00a0${nomMois} ${annee}`;
}

const proteger = (t: string): string =>
  t.replace(/ (?=[%€;:?!»]|kWc|kWh|kVA|kW)/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Pas de « : » ni de « ; » seul en début de ligne. */
const lierPonctuation = (html: string): string => html.replace(/ (?=[:;?!»](?:\s|<|$))/g, '\u00a0').replace(/« /g, '«\u00a0');
const lien = (url: string, texte: string): string => (url.startsWith('https://')
  ? `<a href="${proteger(url)}" target="_blank" rel="noopener">${proteger(texte)}<span class="calcul-invisible"> (nouvel onglet)</span></a>`
  : proteger(texte));
const voir = (r: Regle, texte: string): string => lien(REGLES[r].url, texte);

const P = DONNEES.prixPlein.valeur, C = DONNEES.prixCreux.valeur, V = DONNEES.prixVente.valeur;

/* ---------- Les prix ---------- */
function prix(cle: Cle): string {
  return `<div><dt>${LIGNES[cle].nom}</dt><dd>${LIGNES[cle].valeur(DONNEES[cle].valeur)}</dd></div>`;
}
function lesPrix(): string {
  const seuil = Math.round(DONNEES.fraisVente.valeur / V / 10) * 10;
  return `
    <p>Oui, ce sont les vrais. Le jeu prend le <strong>tarif réglementé</strong>, option heures pleines et heures creuses. Il est publié par la CRE, l’autorité qui surveille le marché de l’énergie.</p>
    <dl class="calcul-prix">${(['prixPlein', 'prixCreux', 'abonnement'] as const).map(prix).join('')}</dl>
    <p class="calcul-date">Prix du ${dateLisible(DONNEES.prixPlein.date)}, toutes taxes comprises, pour une puissance de 6\u00a0kVA. Chez un autre fournisseur, ils peuvent changer.</p>
    <h3>Et l’abonnement ?</h3>
    <p>Il se paie en plus des kWh. Il est le même avec ou sans panneaux. Il ne change donc rien à ton score, et le jeu le laisse de côté.</p>
    <h3>Vendre son soleil</h3>
    <dl class="calcul-prix">${(['prixVente', 'fraisVente'] as const).map(prix).join('')}</dl>
    <p class="calcul-date">Prix de vente du ${dateLisible(DONNEES.prixVente.date)}. Frais fixés par la CRE le ${dateLisible(DONNEES.fraisVente.date)}, taxes comprises.</p>
    <p>Un kWh de soleil utilisé en heures pleines t’évite ${centimes(P)}. Vendu, il rapporte ${centimes(V)}. C’est environ ${nombre(P / V)}\u00a0fois moins.</p>
    <p>Et vendre a des frais fixes. Il faut vendre environ ${kwh(seuil)} par an juste pour les payer. <strong>Si tu vends peu, ça te coûte plus que ça ne rapporte.</strong> Le jeu retire ces frais à chaque saison.</p>`;
}

/* ---------- Les heures creuses ---------- */
const enMots = (p: Plage): string => `de ${direHeure(p.debut)} à ${direHeure(p.fin)}`;
const pct = (h: number): string => `${((h / 24) * 100).toFixed(2)}%`;
const memesPlages = (f: Foyer): boolean => JSON.stringify(f.heuresCreuses.ete) === JSON.stringify(f.heuresCreuses.hiver);

/** Une journée de 0 h à 24 h : bloc haut = heures pleines, bloc bas = heures creuses. */
function barre(nom: string, plages: readonly Plage[]): string {
  const morceaux = plages.flatMap((p) => (p.debut < p.fin ? [p] : [{ debut: 0, fin: p.fin }, { debut: p.debut, fin: 24 }]))
    .sort((a, b) => a.debut - b.debut);
  return `<div class="calcul-jour">
    <p><b>${nom}</b> ${plages.map(enMots).join(', puis ')}</p>
    <div class="calcul-barreau" aria-hidden="true">${morceaux.map((m) => `<i${m.debut === 0 ? ' class="minuit-avant"' : m.fin === 24 ? ' class="minuit-apres"' : ''} style="left:${pct(m.debut)};width:${pct(m.fin - m.debut)}">${m.fin - m.debut >= 4.5 ? 'creuses' : ''}</i>`).join('')}</div>
  </div>`;
}
function dessinHoraires(): string {
  const graduations = `<div class="calcul-heures" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => `<span style="left:${pct(h)}">${h}\u00a0h</span>`).join('')}</div>`;
  return `<figure class="calcul-horaires">
    <figcaption>Les heures creuses des trois familles</figcaption>
    <p class="calcul-legende"><span><i class="haut"></i>Bloc haut : heures pleines</span> <span><i class="bas"></i>Bloc bas : heures creuses</span></p>
    ${LISTE_FOYERS.map((f) => `<div class="calcul-foyer"><h4>${f.nom}</h4>
      ${memesPlages(f) ? barre('Toute l’année,', f.heuresCreuses.ete) : barre('L’été,', f.heuresCreuses.ete) + barre('L’hiver,', f.heuresCreuses.hiver)}
      ${graduations}</div>`).join('')}
  </figure>`;
}
function lesHeuresCreuses(): string {
  return `
    <p>Avec cette option, tu as <strong>8\u00a0heures moins chères par jour</strong>. Au moins 5 se suivent la nuit. Les autres peuvent tomber l’après-midi, surtout d’avril à octobre.</p>
    <p>Elles ne sont pas les mêmes pour tout le monde. C’est le gestionnaire du réseau qui les place, pas toi (${voir('faqCre', 'CRE')}).</p>
    ${dessinHoraires()}
    <h3>Et chez toi ?</h3>
    <p><strong>C’est écrit sur ta facture</strong>, ou dans ton espace client.</p>
    <h3>C’est en train de changer</h3>
    <p>En France, 14,5\u00a0millions de foyers ont cette option. Pour 11\u00a0millions d’entre eux, des heures creuses doivent changer de place (${voir('annexeCre', 'CRE, février 2025')}).</p>
    <p>Le but : les sortir du matin (7\u00a0h à 11\u00a0h) et du début de soirée (17\u00a0h à 23\u00a0h), pour en mettre l’après-midi, quand le soleil produit. Dans le détail, elles peuvent aller :</p>
    <ul class="calcul-points">
      <li><b>L’été,</b> de 23\u00a0h à 7\u00a0h et de 10\u00a0h à 18\u00a0h.</li>
      <li><b>L’hiver,</b> de 21\u00a0h à 7\u00a0h et de 11\u00a0h à 17\u00a0h.</li>
    </ul>
    <p>Ça se fait petit à petit depuis novembre 2025. La fin est prévue en 2027, en octobre selon ${voir('heuresCreuses2026', 'photovoltaique.info')}. Dans le jeu, les horaires d’une famille ne bougent pas pendant les 20\u00a0ans.</p>
    <p class="calcul-date">Ces règles ont été lues directement sur les deux sites.</p>`;
}

/* ---------- Les familles, l'eau, le moral ---------- */
const parAnnee = (jour: (s: Saison) => number): number => JOURS.ete * jour('ete') + JOURS.hiver * jour('hiver');
const maison = (f: Foyer): number => parAnnee((s) => f.base[s] + appareilDuFoyer(f, 'machine', s).kwh + appareilDuFoyer(f, 'ballon', s).kwh);
const cent = (n: number): number => Math.round(n / 100) * 100;

function lesFamilles(): string {
  return `
    <p>Ces personnes sont <strong>inventées</strong>. Leurs heures creuses, elles, copient trois exemples publiés par la CRE.</p>
    <ul class="calcul-points">${LISTE_FOYERS.map((f) => `<li><b>${f.nom}.</b> ${f.resume}. Environ ${kwh(cent(maison(f)))} par an, puis ${kwh(cent(f.kwhVoitureParAn))} de plus avec la voiture.</li>`).join('')}</ul>
    <p>Ces consommations sont <strong>estimées</strong>. Un client moyen au tarif réglementé est à ${kwh(DONNEES.consommationAnnuelle.valeur)} par an, d’après un extrait de la CRE.</p>
    <p>Pour savoir à quelle heure une maison consomme, le jeu part d’une courbe nationale d’Enedis. Il l’adapte à chaque famille. C’est notre estimation, pas une mesure.</p>
    <p>La voiture électrique arrive la ${ANNEE_VOITURE}e\u00a0année.</p>`;
}

/** Les familles qui peuvent avoir une douche tiède ou froide selon l'heure de chauffe. */
const ballonsJustes = (): Foyer[] => LISTE_FOYERS.filter((f) => (['ete', 'hiver'] as const).some((s) =>
  Array.from({ length: 48 }, (_, i) => i / 2).some((h) => douchesDuJour(f.id, s, h).some((d) => d.eau !== 'chaude'))));

function lEauChaude(): string {
  const justes = ballonsJustes();
  return `
    <h3>Ce qui est vrai</h3>
    <ul class="calcul-points">
      <li>Un ballon bien choisi garde l’eau chaude <b>le matin et le soir</b>. Il ne refroidit que de quelques degrés en une nuit.</li>
      <li>Ce qui le vide, ce sont <b>les litres</b>, douche après douche. Pas l’heure.</li>
      <li>Il peut chauffer la nuit ou l’après-midi. La CRE le dit : avec deux plages d’heures creuses, il démarre deux fois, sans effet sur ton confort (${voir('faqCre', 'source')}).</li>
      <li>L’hiver, l’eau du réseau est plus froide. Il faut plus de courant pour la même douche.</li>
    </ul>
    <h3>Ce qui est exagéré</h3>
    <p>${justes.length ? `Chez ${liste(justes.map((f) => f.nom).map((n, i) => (i ? `chez ${n}` : n)))}, le ballon est <strong>un peu trop petit exprès</strong>. La dernière douche peut donc être tiède, et il faut bien choisir l’heure. Avec un ballon de 200\u00a0litres, le jeu leur donnerait toujours de l’eau chaude.` : 'Le ballon ne chauffe qu’une fois par jour. En vrai, il peut démarrer deux fois.'}</p>
    <p>Les litres de chaque douche et la température de l’eau sont des estimations.</p>`;
}

function leMoral(): string {
  const nuit = -confort('martin', 'machine', 'ete', 2);
  const jour = appareilDuFoyer(FOYERS.martin, 'machine', 'ete').kwh * (P - C);
  return `
    <p>Le moral va de 0 à 100. <strong>Il est inventé pour le jeu</strong>, sans source. Une machine en pleine nuit retire ${nombre(nuit)}\u00a0points. Juste avant le réveil, elle gêne moins : à 6\u00a0h, elle n’en retire que ${nombre(-confort('martin', 'machine', 'ete', 6), 1)}. Une douche froide en retire aussi.</p>
    <p>Une famille fatiguée consomme ${pourcent(CONSO_SOIR.fatigue - 1)} de plus le soir, et ${pourcent(CONSO_SOIR.bout - 1)} si elle est à bout. En forme, ${pourcent(1 - CONSO_SOIR.forme)} de moins. C’est inventé aussi.</p>
    <h3>Le bruit la nuit</h3>
    <p>Le <strong>tapage nocturne</strong> existe vraiment, de 22\u00a0h à 7\u00a0h. Lancer une machine la nuit n’est pas interdit. C’est gêner ses voisins qui peut coûter une amende (${voir('bruit', 'Service-Public')}).</p>
    <p>Et l’enjeu est petit. Faire tourner les machines du jour en heures creuses plutôt qu’en heures pleines fait gagner environ ${centimes(jour, 0)} par jour à la famille de Lili.</p>`;
}

/* ---------- Le soleil et les années ---------- */
function leSoleil(): string {
  const part = (s: Saison, a: number, b: number): number => SOLEIL[s].slice(a * 2, b * 2).reduce((x, y) => x + y, 0);
  // Usure comptée comme dans le moteur : des points de la capacité neuve, chaque année.
  const reste = (cycles: number): string => pourcent(1 - DONNEES.usureBatterie.valeur * (1 + SURUSURE_USAGE * cycles) * 10, 0);
  const derniere = P * (1 + DONNEES.haussePrix.valeur - HAUSSE_SURPRISE) ** 19;
  const h = HYPOTHESES;
  return `
    <h3>Le soleil</h3>
    <p>Deux panneaux font 1\u00a0kWc. Près de Strasbourg, ils donnent environ ${kwh(DONNEES.productionAnnuelle.valeur)} par an, dont ${pourcent(DONNEES.partEte.valeur, 0)} d’avril à octobre.</p>
    <p>La courbe de la journée est <strong>calculée</strong> avec la position du soleil, pour un toit plein sud et sans ombre. Ce n’est pas une mesure. L’été, ${pourcent(part('ete', 11, 17), 0)} du soleil arrive entre 11\u00a0h et 17\u00a0h.</p>
    <p>Tout ne tombe pas au bon moment : un nuage passe, la bouilloire démarre. Le jeu compte que ${pourcent(SIMULTANEITE)} du soleil utilisable sert sur le moment. C’est un choix, sans source.</p>
    <h3>Les années qui défilent</h3>
    <p>Tu t’arrêtes quand il se passe quelque chose. Entre deux, le jeu calcule vraiment chaque saison, avec tes derniers réglages.</p>
    <h3>« Remboursé en 10\u00a0ans »</h3>
    <p>C’est une estimation avec <strong>tes réglages du moment</strong> et une météo moyenne. Elle ne compte ni les pannes, ni l’usure, ni la voiture qui arrive plus tard.</p>
    <h3>La météo</h3>
    <p>Une saison dure ${JOURS.ete}\u00a0jours l’été, ${JOURS.hiver} l’hiver. Elle mélange trois sortes de jours, à parts égales. L’été, ils donnent 1,5\u00a0fois, 1\u00a0fois et 0,5\u00a0fois la moyenne. L’hiver, 1,9, 0,8 et 0,3. C’est un choix, pas une mesure. Il compte beaucoup : les jours très clairs donnent trop de soleil d’un coup, les jours sombres pas assez.</p>
    <p>Le temps change aussi d’une saison à l’autre. Les bonnes et les mauvaises années sont donc <strong>plus marquées que dans la vie</strong>. En moyenne, la production reste la bonne.</p>
    <h3>La batterie</h3>
    <p>Elle rend ${pourcent(DONNEES.rendementBatterie.valeur)} de ce qu’elle reçoit. Elle ne rattrape que la moitié des petits décalages de quelques minutes : c’est un choix. Elle s’use même sans servir. Après 10\u00a0ans, il lui reste ${reste(0)} de sa capacité, ou ${reste(1)} si elle se remplit chaque jour.</p>
    <p>En vrai, une batterie est « rarement rentable » pour une maison en France, selon ${voir('batterie', 'photovoltaique.info')}.</p>
    <h3>Les pannes et les surprises</h3>
    <p>L’onduleur rend le courant des panneaux utilisable à la maison. Dans le jeu, il lâche <strong>entre 10 et 15\u00a0ans</strong>, et chaque visite d’entretien lui donne 2\u00a0ans de plus. En vrai, près de 2 sur 3 marchent encore sans panne après 15\u00a0ans. Attendre une saison pour comparer les devis baisse le prix de ${pourcent(h.remiseDevis)}. C’est un choix du jeu.</p>
    <p>Canicule, hiver gris : ça existe, mais la date et la force sont choisies pour le jeu. Un hiver gris retire ${pourcent(1 - h.productionGris)} de production.</p>
    <p>La grêle, la poussière et le vendeur à la porte existent aussi. Mais leurs dates sont tirées au sort, et deux chiffres sont <strong>choisis par nous</strong> : des panneaux sales produisent ${pourcent(1 - h.productionSale, 0)} de moins le temps d’une saison, et le vendeur demande ${nombre(h.facteurDemarcheur)}\u00a0fois le vrai prix.</p>
    <p>La batterie à moitié prix est une promotion inventée. L’arbre qui fait de l’ombre retire ${pourcent(1 - h.ombre, 0)} de production : c’est aussi <strong>notre choix</strong>, car en vrai la perte va de presque rien à plus de la moitié, selon l’ombre et le câblage.</p>
    <h3>La dette et le chauffe-eau</h3>
    <p>La banque du jeu s’arrête à −\u00a0${eurosRonds(-LIMITE_DETTE)}. Elle laisse toujours passer les réparations et les petites dépenses, jusqu’à ${eurosRonds(PETITE_DEPENSE)} : ton compte peut donc descendre un peu plus bas. C’est une règle du jeu.</p>
    <p>Un chauffe-eau thermodynamique lâche au bout de ${DONNEES.dureeThermo.valeur}\u00a0ans. Son entretien n’est pas compté : en vrai, il rapporte donc un peu moins.</p>
    <h3>La vie de la famille</h3>
    <p>Un bébé, un ado sous la douche, un parent qui travaille à la maison : la consommation change pour de bon. Les ordres de grandeur sont plausibles, mais ce sont <strong>nos hypothèses</strong>. L’écart de prix entre un frigo courant et un frigo très sobre (${eurosRonds(h.surcoutFrigo)}) en est une aussi.</p>
    <p>Ta facture est toujours comparée à celle de la même famille, à la même époque, sans panneaux et sans gestes. À la fin, le jeu sépare l’argent du soleil et celui des gestes, car étendre le linge rapporte aussi sans panneaux.</p>
    <h3>« Le point » et les défis</h3>
    <p>« À ce rythme » prolonge ta dernière année, sans deviner la météo, les pannes ni la hausse des prix. Les objectifs des défis sont <strong>choisis pour le jeu</strong>, d’après des parties simulées.</p>
    <h3>Les prix dans 20\u00a0ans</h3>
    <p>Personne ne les connaît. Le jeu compte ${parAn(DONNEES.haussePrix.valeur)} en moyenne : ${parAn(DONNEES.haussePrix.valeur - HAUSSE_SURPRISE)} d’office, et jusqu’à deux hausses surprises de ${pourcent(h.hausse)}. Le kWh en heures pleines passe ainsi de ${centimes(P, 0)} à ${centimes(derniere, 0)} la dernière année, ou ${centimes(derniere * (1 + h.hausse) ** 2, 0)} avec les deux surprises.</p>
    <p class="calcul-effet"><strong>Ce que ça change :</strong> beaucoup. Dans nos essais, si le prix ne montait pas du tout, le même joueur finirait 1\u00a0300 à 1\u00a0800\u00a0€ plus bas. Il resterait dans le vert, mais des panneaux posés lui feraient perdre un peu d’argent. Seul le petit kit resterait un bon achat.</p>
    <h3>Le prix des panneaux</h3>
    <p>Le jeu compte ${eurosRonds(DONNEES.coutPanneaux.valeur)} par kWc, même pour deux panneaux. En vrai, un petit chantier coûte plus cher par panneau.</p>
    <p>Ton panneau de départ et le petit kit sont à <strong>poser toi-même</strong> : ${eurosRonds(DONNEES.coutKit.valeur * 0.5)} le panneau. C’est un prix moyen de comparateur, sans la livraison ni les fixations. Il faut déclarer un tel kit à Enedis, c’est gratuit.</p>
    <p class="calcul-effet"><strong>Ce que ça change :</strong> le jeu est trop généreux quand tu achètes petit à petit.</p>`;
}

function leCompteur(): string {
  const depart = DEPART.puissance * DONNEES.coutKit.valeur + DEPART.batterie * DONNEES.coutBatterie.valeur;
  return `
    <p class="calcul-formule"><span>facture évitée</span> <span><b>+</b> soleil vendu</span> <span><b>−</b> frais de vente</span> <span><b>−</b> achats</span></p>
    <p>La <strong>facture évitée</strong>, c’est la différence avec la même maison sans panneaux. Cette maison profite déjà des heures creuses. Déplacer un appareil peut donc te faire perdre un peu, si l’heure est mauvaise.</p>
    <p>Tu démarres avec un panneau et ${kwh(DEPART.batterie)} de batterie, que tu viens de payer. Ton compte commence à −\u00a0${eurosRonds(depart)}.</p>
    <p>Le <strong>kWh</strong> compte l’énergie, comme sur ta facture. Le <strong>kWc</strong> dit la taille des panneaux.</p>`;
}

function laisseDeCote(): string {
  return `
    <p>Pour rester simple, le jeu oublie des choses.</p>
    <h3>Ce qui rend le jeu trop généreux</h3>
    <ul class="calcul-points">
      <li>l’assurance et le contrôle électrique ;</li>
      <li>les intérêts, si tu empruntes ;</li>
      <li>les arbres, les voisins et les toits mal orientés ;</li>
      <li>les travaux pour passer en triphasé. Au-dessus de ${nombre(PUISSANCE_MAX)}\u00a0kWc, il faut parfois changer le branchement. Le toit du jeu s’arrête donc là.</li>
    </ul>
    <h3>Ce qui le rend trop sévère</h3>
    <ul class="calcul-points">
      <li>les aides, comme la TVA réduite, rare en 2026 ;</li>
      <li>tout ce que tes panneaux rapporteront après la 20e\u00a0année.</li>
    </ul>
    <h3>Ce qui dépend de toi</h3>
    <ul class="calcul-points">
      <li>le chauffage électrique. Il demande beaucoup de courant l’hiver, quand les panneaux produisent peu ;</li>
      <li>les week-ends et les vacances. Dans le jeu, tous les jours d’une saison se ressemblent ;</li>
      <li>les autres contrats, comme Tempo ou le prix unique ;</li>
      <li>les impôts sur la vente, pour les plus grandes installations.</li>
    </ul>`;
}

/* ---------- L'atelier ---------- */
function lAtelier(): string {
  return `
    <p>« Tester un investissement » fait le même calcul que le jeu, demi-heure par demi-heure, avec de vraies tailles d’installation.</p>
    <ul class="calcul-points">
      <li><strong>De vraies tailles.</strong> ${eurosRonds(DONNEES.coutPose3.valeur)} pour 3\u00a0kWc posés, ${eurosRonds(DONNEES.coutPose6.valeur)} pour 6. Le jeu, lui, vend les panneaux posés par deux, ce qui est trop généreux : un si petit chantier coûterait plus cher.</li>
      <li><strong>Pas de surprise.</strong> Ni panne, ni canicule. L’onduleur est changé à ${ans(DONNEES.vieOnduleurMoyenne.valeur)}. La batterie s’arrête à ${ans(DONNEES.vieBatterie.valeur)}.</li>
      <li><strong>Un kit ne vend rien.</strong> Posé soi-même, il n’a pas droit au contrat d’achat. Son surplus est donné.</li>
    </ul>
    <p><strong>Le jeu donne à peu près le même résultat.</strong> Deux panneaux posés pour ${eurosRonds(2 * 0.5 * DONNEES.coutPanneaux.valeur)} remboursent tout juste leur prix en 20\u00a0ans. Le petit kit, lui, est remboursé en 4 à 7\u00a0ans.</p>
    <p>Un vrai résultat dépend du toit, de l’ombre et du devis. Il peut s’écarter de plusieurs années.</p>`;
}

/* ---------- Les sources ---------- */
const pastille = (l: Donnee['lecture']): string => `<span class="calcul-lecture" data-lecture="${l}">${LECTURES[l]}</span>`;
function ligneChiffre(cle: Cle): string {
  const d: Donnee = DONNEES[cle];
  return `<div class="calcul-chiffre">
    <dt>${LIGNES[cle].nom}${REPERES.has(cle) ? ' <small>(repère, hors calcul)</small>' : ''}</dt>
    <dd class="calcul-valeur">${LIGNES[cle].valeur(d.valeur)}</dd>
    <dd class="calcul-source">${pastille(d.lecture)} ${dateLisible(d.date)}. ${lien(d.url, d.source)}.${d.note && !NOTE_DEJA_DITE.has(cle) ? ` ${proteger(d.note)}` : ''}</dd>
  </div>`;
}
function ligneRegle(r: Regle): string {
  const x = REGLES[r];
  return `<div class="calcul-chiffre"><dt>Pour savoir : ${x.sert}</dt>
    <dd class="calcul-source">${pastille('directe')} ${dateLisible(x.date)}. ${lien(x.url, x.nom)}.</dd></div>`;
}
function lesSources(): string {
  const n = (l: Donnee['lecture']): number => Object.values(DONNEES).filter((d) => d.lecture === l).length;
  return `
    <p>Chaque chiffre dit comment il a été trouvé.</p>
    <ul class="calcul-points calcul-cles">
      <li>${pastille('directe')} La page a été ouverte. Le chiffre y est, ou la fourchette où on l’a choisi. ${n('directe')}\u00a0chiffres.</li>
      <li>${pastille('extrait')} Vu dans le résumé d’un moteur de recherche. Reste à vérifier. ${n('extrait')}\u00a0chiffres.</li>
      <li>${pastille('hypothese')} Décidé pour le jeu, parfois à partir de vrais chiffres. ${n('hypothese')}\u00a0chiffres.</li>
    </ul>
    <p><strong>Des sites n’ont pas pu être ouverts :</strong> ADEME, EDF, Enedis, Insee et les statistiques du ministère. PVGIS, l’outil européen qui estime le soleil, était en panne.</p>
    ${GROUPES.map((g) => `<details class="calcul-groupe"><summary><b role="heading" aria-level="3">${g.titre}</b></summary><dl class="calcul-chiffres">${g.cles.map(ligneChiffre).join('')}${(g.regles ?? []).map(ligneRegle).join('')}</dl></details>`).join('')}`;
}

/* ---------- La page ---------- */
const SECTIONS: { id: string; titre: string; accroche: string; corps: () => string }[] = [
  { id: 'prix', titre: 'Les prix', accroche: 'Vrais, datés, taxes comprises', corps: lesPrix },
  { id: 'creuses', titre: 'Les heures creuses', accroche: '8 par jour, différentes selon le foyer', corps: lesHeuresCreuses },
  { id: 'compteur', titre: 'Ton compteur', accroche: 'Ce qui le fait monter et descendre', corps: leCompteur },
  { id: 'familles', titre: 'Les trois familles', accroche: 'Inventées, avec des horaires réalistes', corps: lesFamilles },
  { id: 'eau', titre: 'L’eau chaude', accroche: 'Ce qui est vrai, ce qui est exagéré', corps: lEauChaude },
  { id: 'moral', titre: 'Le moral et le bruit', accroche: 'Inventé pour le jeu', corps: leMoral },
  { id: 'soleil', titre: 'Le soleil et les années', accroche: 'Météo, batterie, pannes, prix qui montent', corps: leSoleil },
  { id: 'atelier', titre: 'L’atelier d’investissement', accroche: 'Plus proche d’un vrai devis', corps: lAtelier },
  { id: 'oublis', titre: 'Ce qu’on a laissé de côté', accroche: 'Assurance, aides, chauffage…', corps: laisseDeCote },
  { id: 'sources', titre: 'Toutes les sources', accroche: 'Chaque chiffre, sa page et sa date', corps: lesSources },
];

/** « À 6 h, c'est creux ou plein ? » : la réponse dépend de la famille. */
function aSixHeures(): string {
  const creux = LISTE_FOYERS.filter((f) => dansPlages(6, f.heuresCreuses.hiver));
  const pleins = LISTE_FOYERS.filter((f) => !creux.includes(f));
  const gens = (l: Foyer[]): string => l.map((f) => `pour ${f.nom}`).join(', et ');
  if (!creux.length || !pleins.length) return 'Ça dépend du foyer. Regarde « Les heures creuses ».';
  return `Ça dépend du foyer. Dans le jeu, à 6\u00a0h l’hiver, c’est encore creux ${gens(creux)}. C’est déjà plein ${gens(pleins)}.`;
}

export function creerPageCalcul(hote: HTMLElement, fermer: () => void): void {
  const retour = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const page = document.createElement('div');
  page.className = 'calcul';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'calcul-titre');
  page.tabIndex = -1;

  page.innerHTML = `
  <div class="calcul-feuille">
    <header class="calcul-entete">
      <p class="calcul-plaque">Notice du compteur</p>
      <h1 id="calcul-titre" tabindex="-1">Comment c’est calculé</h1>
    </header>

    <p class="calcul-avis"><strong>C’est un jeu, pas un conseil financier.</strong> Il ne dit pas ce que des panneaux rapporteraient chez toi.</p>

    <section class="calcul-bref" aria-label="En bref">
      <h2>Les prix sont vrais ?</h2>
      <p>Oui. ${centimes(P)} en heures pleines, ${centimes(C)} en heures creuses. C’est le tarif réglementé du ${dateLisible(DONNEES.prixPlein.date)}, publié par la CRE.</p>
      <h2>Avec l’abonnement ?</h2>
      <p>Non, il est à part : ${eurosRonds(DONNEES.abonnement.valeur)} par an. Avec ou sans panneaux, tu paies le même.</p>
      <h2>À 6\u00a0h, c’est creux ou plein ?</h2>
      <p>${lierPonctuation(aSixHeures())}</p>
    </section>

    <div class="calcul-sections">
      ${SECTIONS.map((s) => `<details id="calcul-${s.id}"><summary><span><b role="heading" aria-level="2">${s.titre}</b><small>${s.accroche}</small></span></summary><div class="calcul-corps">${lierPonctuation(s.corps())}</div></details>`).join('')}
    </div>

    <p class="calcul-avis"><strong>Ce n’est pas un conseil financier.</strong> Avant d’acheter, demande plusieurs devis et un avis indépendant.</p>
    <p class="calcul-prive">Pas de compte à créer. Le jeu n’envoie rien de ta partie, sauf si tu choisis de partager ton résultat.</p>
  </div>
  <div class="calcul-barre"><button type="button" class="calcul-fermer">Fermer la notice</button></div>`;

  const quitter = (): void => {
    page.remove();
    fermer();
    if (retour?.isConnected && (document.activeElement === document.body || !document.activeElement)) retour.focus();
  };
  page.querySelector<HTMLButtonElement>('.calcul-fermer')!.addEventListener('click', quitter);
  page.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      quitter();
      return;
    }
    if (e.key !== 'Tab') return;
    const premier = page.querySelector<HTMLElement>('summary')!;
    const dernier = page.querySelector<HTMLElement>('.calcul-fermer')!;
    const actif = document.activeElement;
    if (e.shiftKey && (actif === premier || actif === page || (actif as HTMLElement | null)?.id === 'calcul-titre')) {
      e.preventDefault();
      dernier.focus();
    } else if (!e.shiftKey && actif === dernier) {
      e.preventDefault();
      premier.focus();
    }
  });

  hote.append(page);
  page.querySelector<HTMLElement>('#calcul-titre')!.focus({ preventScroll: true });
}
