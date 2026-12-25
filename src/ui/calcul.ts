// Page « Comment c'est calculé ». Les chiffres viennent tous de DONNEES.
import './calcul.css';
import { DONNEES, type Donnee } from '../donnees';
import { HYPOTHESES } from '../evenements/index';
import { CONSO_SOIR, CONFORT } from '../moteur/famille';
import { BASE_PAR_JOUR, DEPART, SIMULTANEITE, SURUSURE_USAGE } from '../moteur/hypotheses';

type Cle = keyof typeof DONNEES;

const nombre = (n: number, decimales = 0): string =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n);
const entier = (n: number): string => nombre(n);
const euros = (n: number): string => `${nombre(n, 2)}\u00a0€`;
const eurosRonds = (n: number): string => `${entier(n)}\u00a0€`;
/** Prix d'un kWh en centimes, sans zéro inutile : 21,42 ou 1,1. */
const centimes = (n: number): string =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n * 100)}\u00a0centimes`;
const pourcent = (n: number): string =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n * 100)}\u00a0%`;

/** Nom courant et mise en forme de chaque donnée. Une clé oubliée bloque la compilation. */
const LIGNES: Record<Cle, { nom: string; valeur: (n: number) => string }> = {
  prixPlein: { nom: 'Acheter 1 kWh en heures pleines', valeur: centimes },
  prixCreux: { nom: 'Acheter 1 kWh en heures creuses', valeur: centimes },
  prixVente: { nom: 'Vendre 1 kWh de surplus, hors taxes', valeur: centimes },
  haussePrix: { nom: 'Hausse du prix d’achat', valeur: (n) => `${pourcent(n)} par an` },
  indexationVente: { nom: 'Hausse du prix de vente', valeur: (n) => `${pourcent(n)} par an` },
  coutPanneaux: { nom: 'Panneaux, pour 1 kWc posé', valeur: eurosRonds },
  coutBatterie: { nom: 'Batterie, pour 1 kWh', valeur: eurosRonds },
  coutPilotage: { nom: 'Pilotage automatique posé', valeur: eurosRonds },
  coutOnduleur: { nom: 'Onduleur, pour 1 kWc', valeur: eurosRonds },
  vieOnduleur: { nom: 'Durée de vie de l’onduleur', valeur: (n) => `${entier(n)}\u00a0ans` },
  productionAnnuelle: { nom: 'Production de 1 kWc en un an', valeur: (n) => `${entier(n)}\u00a0kWh` },
  partEte: { nom: 'Part produite d’avril à septembre', valeur: pourcent },
  usurePanneaux: { nom: 'Usure des panneaux', valeur: (n) => `${pourcent(n)} par an` },
  viePanneaux: { nom: 'Durée de vie des panneaux', valeur: (n) => `${entier(n)}\u00a0ans` },
  vieBatterie: { nom: 'Durée de vie d’une batterie', valeur: (n) => `${entier(n)}\u00a0ans` },
  usureBatterie: { nom: 'Capacité perdue par une batterie', valeur: (n) => `${pourcent(n)} par an` },
  rendementBatterie: { nom: 'Énergie rendue par la batterie', valeur: pourcent },
  consommationAnnuelle: { nom: 'Consommation d’un foyer en un an', valeur: (n) => `${entier(n)}\u00a0kWh` },
  ballon: { nom: 'Chauffe-eau, en un an', valeur: (n) => `${entier(n)}\u00a0kWh` },
  machine: { nom: 'Lave-linge, lave-vaisselle et sèche-linge, en un an', valeur: (n) => `${entier(n)}\u00a0kWh` },
  voiture: { nom: 'Voiture électrique, en un an', valeur: (n) => `${entier(n)}\u00a0kWh` },
};

const GROUPES: { titre: string; cles: Cle[] }[] = [
  { titre: 'Le prix du courant', cles: ['prixPlein', 'prixCreux', 'prixVente', 'haussePrix', 'indexationVente'] },
  { titre: 'Le prix du matériel', cles: ['coutPanneaux', 'coutBatterie', 'coutPilotage', 'coutOnduleur'] },
  { titre: 'Le soleil et l’usure', cles: ['productionAnnuelle', 'partEte', 'usurePanneaux', 'viePanneaux', 'vieOnduleur', 'vieBatterie', 'usureBatterie', 'rendementBatterie'] },
  { titre: 'La maison', cles: ['consommationAnnuelle', 'ballon', 'machine', 'voiture'] },
];

const LECTURES: Record<Donnee['lecture'], string> = {
  directe: 'Lu sur la page de la source.',
  extrait: 'Lu dans un extrait de recherche.',
  hypothese: 'Hypothèse du jeu, pas une mesure.',
};

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateLisible(date: string): string {
  const [annee, mois, jour] = date.split('-');
  const nomMois = mois ? MOIS[Number(mois) - 1] : undefined;
  if (!nomMois) return annee ?? date;
  if (!jour) return `${nomMois} ${annee}`;
  return `${Number(jour) === 1 ? '1er' : Number(jour)} ${nomMois} ${annee}`;
}

const proteger = (t: string): string =>
  t.replace(/ (?=[%€;:]|kWc|kWh|kVA|kW)/g, '\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function ligneChiffre(cle: Cle): string {
  const d: Donnee = DONNEES[cle];
  const source = d.url.startsWith('https://')
    ? `<a href="${proteger(d.url)}" target="_blank" rel="noopener">${proteger(d.source)}<span class="calcul-invisible"> (nouvel onglet)</span></a>`
    : proteger(d.source);
  return `<div class="calcul-chiffre">
    <dt>${LIGNES[cle].nom}</dt>
    <dd class="calcul-valeur">${LIGNES[cle].valeur(d.valeur)}</dd>
    <dd class="calcul-source">${source}. Date\u00a0:\u00a0${dateLisible(d.date)}.
      <span class="calcul-lecture" data-lecture="${d.lecture}">${LECTURES[d.lecture]}</span>${d.note ? ` ${proteger(d.note)}` : ''}</dd>
  </div>`;
}

function exemple(): string {
  const plein = DONNEES.prixPlein.valeur;
  const vente = DONNEES.prixVente.valeur;
  const evite = 80 * plein;
  const vendu = 20 * vente;
  return `<div class="calcul-exemple">
    <h3>Un exemple avec 100 kWh de soleil</h3>
    <p>Tu en utilises 80 en journée. Tu vends les 20 autres.</p>
    <dl class="calcul-addition">
      <div><dt>80 kWh pas achetés, à ${centimes(plein)}</dt><dd>+${euros(evite)}</dd></div>
      <div><dt>20 kWh vendus, à ${centimes(vente)}</dt><dd>+${euros(vendu)}</dd></div>
      <div class="calcul-total"><dt>Ton gain</dt><dd>+${euros(evite + vendu)}</dd></div>
    </dl>
    <p>Si tu avais tout vendu, tu aurais gagné ${euros(100 * vente)}. Utiliser son soleil rapporte ici bien plus que le vendre.</p>
  </div>`;
}

/** Réglages des événements, sans source : ils sont présentés comme des choix de jeu. */
function surprises(): { nom: string; texte: string }[] {
  const h = HYPOTHESES;
  const ecart = (facteur: number): string => pourcent(Math.abs(facteur - 1));
  return [
    { nom: 'Canicule', texte: `${ecart(h.productionCanicule)} de production en plus. Avec la clim, tu consommes ${ecart(h.soirClim)} de plus le soir. Avec un ventilateur à ${eurosRonds(h.coutVentilateur)}, ${ecart(h.soirVentilateur)} de plus.` },
    { nom: 'Hiver gris', texte: `${ecart(h.productionGris)} de production en moins et ${ecart(h.soirGris)} de courant en plus le soir. Avec un film à ${eurosRonds(h.coutFilm)} sur les fenêtres, ${ecart(h.soirFilm)} de moins le soir.` },
    { nom: 'Le courant augmente', texte: `${pourcent(h.hausse)} d’un coup, pour de bon. Couper les veilles coûte ${eurosRonds(h.coutVeilles)} et retire ${ecart(h.soirVeilles)} de courant le soir, pendant six mois.` },
    { nom: 'Onduleur en panne', texte: `Les panneaux ne donnent plus que ${pourcent(h.productionPanne)} de leur production. Attendre six mois fait baisser le devis de ${pourcent(h.remiseDevis)}.` },
    { nom: 'Batterie fatiguée', texte: `La ménager retire ${ecart(h.batterieMenagee)} de stockage. La pousser à fond peut lui en faire perdre ${ecart(h.batterieLachee)} quelques années plus tard.` },
  ];
}

/** Simplifications : ce que fait le jeu, puis ce que cela change. */
function simplifications(): { titre: string; texte: string; effet: string }[] {
  const kwh = (n: number): string => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n)}\u00a0kWh`;
  // Usure comptée comme dans le moteur : des points de la capacité neuve, chaque année.
  const resteBatterie = (cycles: number): string =>
    `${entier(100 * (1 - DONNEES.usureBatterie.valeur * (1 + SURUSURE_USAGE * cycles) * DONNEES.vieBatterie.valeur))}\u00a0%`;
  return [
    { titre: 'Une journée vaut six mois', texte: 'Le jeu calcule une journée, puis la répète pendant environ 182 jours. La météo de cette journée compte pour tout le semestre.', effet: 'les bonnes et les mauvaises surprises sont plus fortes que dans la vie.' },
    { titre: 'Quatre moments par jour', texte: `Matin, midi, soir et nuit. Le jeu ne voit pas le nuage qui passe ni la bouilloire qui s’allume. Alors il ne compte qu’une partie du soleil que la maison pourrait utiliser sur le moment : ${pourcent(SIMULTANEITE.matin)} le matin, ${pourcent(SIMULTANEITE.midi)} à midi, ${pourcent(SIMULTANEITE.soir)} le soir. Le reste part en batterie ou se vend.`, effet: 'ces trois chiffres sont des hypothèses du jeu, sans source. Chez toi, ce peut être plus ou moins.' },
    { titre: 'Les heures creuses sont la nuit', texte: 'En vrai, une partie des heures creuses passe l’après-midi en été pour beaucoup de foyers.', effet: 'le jeu est un peu trop généreux. Il surestime ce que tu économises à midi.' },
    { titre: 'Le courant augmente chaque année', texte: `Son prix monte de ${pourcent(DONNEES.haussePrix.valeur)} par an, plus quelques hausses surprises. Personne ne connaît les prix des 20 prochaines années.`, effet: 'si les prix montent plus vite, les panneaux rapportent plus. S’ils baissent, ils rapportent moins.' },
    { titre: 'Des prix de matériel plutôt bas', texte: 'Les panneaux, l’onduleur et le pilotage sont comptés à des prix favorables. Deux panneaux coûtent le même tarif qu’un grand chantier. En vrai, une petite pose coûte sans doute plus cher par panneau.', effet: 'le jeu est trop généreux, surtout quand tu achètes peu à peu.' },
    { titre: 'Le prix de la batterie est un choix', texte: `Le jeu prend ${eurosRonds(DONNEES.coutBatterie.valeur)} par kWh. Les prix annoncés avec la pose vont de 600 à 1\u00a0200\u00a0€.`, effet: 'le jeu est plutôt généreux. Au prix fort, une batterie est bien plus dure à rembourser.' },
    { titre: 'Une seule sorte de batterie', texte: `Elle rend ${pourcent(DONNEES.rendementBatterie.valeur)} de l’énergie reçue. Ce chiffre vient d’un fabricant, pour un seul modèle. Avec le temps, elle stocke moins. Après ${entier(DONNEES.vieBatterie.valeur)} ans, il lui reste environ ${resteBatterie(0)} de sa capacité, ou ${resteBatterie(1)} si elle se remplit chaque jour. Cet écart lié à l’usage est un choix du jeu.`, effet: 'le jeu est sans doute un peu généreux sur l’énergie rendue. Pour l’usure, il s’appuie sur des batteries plus anciennes, donc il peut être trop sévère.' },
    { titre: 'Pas d’aides, d’impôts ni de crédit', texte: 'Le jeu ignore les aides, les impôts et les intérêts d’un emprunt. Il ignore aussi l’entretien courant. Être dans le rouge ne coûte rien de plus.', effet: 'une aide rendrait l’achat plus facile. Un crédit le rendrait plus cher.' },
    { titre: 'Pas de chauffage électrique', texte: `La maison se chauffe surtout autrement. Sans les machines, le chauffe-eau ni la voiture, elle consomme ${kwh(BASE_PAR_JOUR.ete)} par jour en été et ${kwh(BASE_PAR_JOUR.hiver)} en hiver : plus de lumière, de cuisine et un petit appoint. Ces deux chiffres sont des choix du jeu.`, effet: 'une maison chauffée à l’électricité achète bien plus de courant en hiver, quand les panneaux produisent peu.' },
    { titre: 'Une famille avec un moral', texte: `Le moral va de 0 à 100. Chaque semestre, il bouge selon l’heure des appareils. Une machine la nuit retire ${-CONFORT.machine.hiver.soir} points, car elle réveille Lili. Un chauffe-eau lancé le matin en hiver en retire ${-CONFORT.ballon.hiver.matin}, car la douche est froide. Lancé la nuit, il en ajoute ${CONFORT.ballon.hiver.soir} : l’eau est chaude au réveil, comme en vrai. Une famille fatiguée consomme ${pourcent(CONSO_SOIR.fatigue - 1)} de plus le soir, et ${pourcent(CONSO_SOIR.bout - 1)} si elle est à bout. En forme, ${pourcent(1 - CONSO_SOIR.forme)} de moins.`, effet: 'ces points sont inventés pour le jeu. Chez toi, une machine silencieuse ou un départ différé change tout.' },
    { titre: 'Des surprises inventées', texte: 'Canicule, hiver gris, panne : ces moments existent. Leur date et leur force sont choisies pour le jeu. Les réglages sont écrits plus bas.', effet: 'dans la vie, tu peux en avoir plus, moins, ou pas du tout.' },
    { titre: 'Tout s’arrête après 20 ans', texte: `Des panneaux peuvent durer environ ${entier(DONNEES.viePanneaux.valeur)} ans. Le jeu ne compte rien après la vingtième année.`, effet: 'le jeu est trop sévère avec les achats tardifs.' },
    { titre: 'Des chiffres encore à vérifier', texte: 'Les prix du courant, le tarif de vente et le prix des panneaux ont été lus sur leur page. Les autres chiffres viennent d’extraits affichés par un moteur de recherche.', effet: 'une erreur ou un oubli reste possible, dans un sens ou dans l’autre.' },
  ];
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

    <section class="calcul-avis" aria-labelledby="calcul-avis">
      <h2 id="calcul-avis">C’est un jeu, pas un conseil financier</h2>
      <p>Il montre des idées vraies avec des calculs simplifiés. Il ne dit pas ce que rapporterait une installation chez toi. Avant d’acheter, demande plusieurs devis et un avis indépendant.</p>
    </section>

    <section aria-labelledby="calcul-compte">
      <h2 id="calcul-compte">Le compte</h2>
      <p>Le compteur additionne ce que ton installation rapporte et retire ce qu’elle coûte.</p>
      <p class="calcul-formule"><span>facture évitée</span> <span><b>+</b> vente du surplus</span> <span><b>−</b> achats</span></p>
      <p>La <strong>facture évitée</strong>, c’est la différence avec la même maison sans panneaux. Dans cette maison, les appareils tournent la nuit, quand le courant est moins cher.</p>
      <p>Le <strong>kWh</strong> est l’unité d’énergie de ta facture. Le <strong>kWc</strong> mesure la taille des panneaux : ici, deux panneaux font 1 kWc.</p>
      ${exemple()}
      <p>Tu démarres avec un panneau et ${entier(DEPART.batterie)}\u00a0kWh de batterie. Ton compte commence donc à −${eurosRonds(DEPART.puissance * DONNEES.coutPanneaux.valeur + DEPART.batterie * DONNEES.coutBatterie.valeur)}.</p>
      <p>Les achats font descendre le compte tout de suite. Deux panneaux de plus : −${eurosRonds(DONNEES.coutPanneaux.valeur)}. Deux kWh de batterie : −${eurosRonds(2 * DONNEES.coutBatterie.valeur)}. Il faut ensuite des années pour remonter.</p>
      <p>Un appareil déplacé de la nuit vers midi évite le tarif de nuit, soit ${centimes(DONNEES.prixCreux.valeur)} par kWh. C’est un peu moins que dans l’exemple.</p>
    </section>

    <section aria-labelledby="calcul-simple">
      <h2 id="calcul-simple">Ce que le jeu simplifie</h2>
      <ol class="calcul-simplifications">
        ${simplifications().map((s) => `<li><h3>${s.titre}</h3><p>${s.texte}</p><p class="calcul-effet"><strong>Effet :</strong> ${s.effet}</p></li>`).join('')}
      </ol>
    </section>

    <section aria-labelledby="calcul-chiffres">
      <h2 id="calcul-chiffres">Les chiffres</h2>
      <p>Chaque chiffre dit comment il a été lu. « Lu dans un extrait de recherche » veut dire que le chiffre reste à vérifier sur la page. « Hypothèse » veut dire que c’est un choix du jeu.</p>
      <p>L’onduleur rend le courant des panneaux utilisable à la maison.</p>
      ${GROUPES.map((g) => `<h3>${g.titre}</h3><dl class="calcul-chiffres">${g.cles.map(ligneChiffre).join('')}</dl>`).join('')}
      <h3>Les surprises</h3>
      <p class="calcul-intro">Ces chiffres n’ont pas de source. Ce sont des choix du jeu.</p>
      <dl class="calcul-chiffres">${surprises().map((x) => `<div class="calcul-chiffre"><dt><strong>${x.nom}</strong></dt><dd>${x.texte}</dd></div>`).join('')}</dl>
    </section>

    <section aria-labelledby="calcul-prive">
      <h2 id="calcul-prive">Ta vie privée</h2>
      <p>Pas de compte à créer. Le jeu tourne dans ton téléphone et n’envoie rien de ta partie. Un résultat part seulement si tu choisis de le partager.</p>
    </section>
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
    const cibles = [...page.querySelectorAll<HTMLElement>('a[href], button')];
    const premier = cibles[0]!;
    const dernier = cibles[cibles.length - 1]!;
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
