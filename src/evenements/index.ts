// Événements : tirage et effets. Fonctions pures, aucune dépendance à l'affichage.
// Tout le passé se lit dans etat.historique[i].choix.evenement (id de l'option choisie).
import { DONNEES } from '../donnees';
import { FOYERS } from '../moteur/foyers';
import type { Etat, Evenement, OptionEvenement, TypeEvenement } from '../moteur/types';
import { EFFET_NEUTRE, type EffetEvenement } from './types';

export type { EffetEvenement } from './types';
export { EFFET_NEUTRE } from './types';

/** Hypothèses de jeu, sans source. Les coûts réels viennent de DONNEES. */
export const HYPOTHESES = {
  /** Canicule : environ +10 % de soleil, moins 5 % car un panneau chaud produit un peu moins bien. */
  productionCanicule: 1.05,
  /** Clim mobile : environ 1 kW, 6 h par soir, 30 soirs, lissés sur les 214 soirs de l'été. */
  soirClim: 1.4,
  soirVentilateur: 1.05,
  coutVentilateur: 25,
  /** Hiver gris : production d'hiver amputée d'un quart. */
  productionGris: 0.75,
  /** Lampes et chauffage d'appoint tournent un peu plus. */
  soirGris: 1.1,
  /** Film de survitrage, à refaire chaque hiver : il réduit le chauffage d'appoint. */
  soirFilm: 0.95,
  coutFilm: 25,
  /** Marche de prix en plus de la hausse annuelle. Deux au plus par partie. */
  hausse: 0.05,
  /** Veilles coupées : effet compté une seule saison, le temps que l'habitude s'use. */
  soirVeilles: 0.85,
  coutVeilles: 20,
  /** Onduleur en panne : il redémarre par à-coups. */
  productionPanne: 0.3,
  /** Remise obtenue en prenant une saison pour comparer les devis. La même été comme hiver : c'est le soleil perdu
   *  en attendant qui change tout. Attendre se défend l'hiver, coûte cher l'été, sauf si un grand toit vend presque tout. */
  remiseDevis: 0.12,
  /** Batterie ménagée : on n'utilise plus toute sa capacité, mais elle tient. */
  batterieMenagee: 0.8,
  /** Batterie poussée jusqu'au bout : elle perd 60 % de sa capacité environ 3 ans plus tard. */
  batterieLachee: 0.4,
} as const;

/** Âge moyen (tours) à partir duquel la batterie fatigue : 12 ans. */
const AGE_BATTERIE = 24;
/** kWh ajoutés par un achat de batterie (règle du jeu). */
const KWH_PAR_ACHAT = 2;
const PREMIER_TOUR = 3;
/** Tours calmes d'affilée avant un événement garanti : assure au moins 5 événements par partie. */
const CALME_MAX = 6;
const PANNE_DEBUT = 20; // année 11
const PANNE_FIN = 25;   // année 13

const TYPE_PAR_OPTION: Record<string, TypeEvenement> = {
  'canicule-clim': 'canicule', 'canicule-ventilateur': 'canicule',
  'gris-film': 'hiver-gris', 'gris-rien': 'hiver-gris',
  'prix-veilles': 'hausse-prix', 'prix-laisser': 'hausse-prix',
  'panne-reparer': 'panne', 'panne-attendre': 'panne',
  'batterie-remplacer': 'batterie-vieillit', 'batterie-menager': 'batterie-vieillit',
  'batterie-garder': 'batterie-vieillit', 'batterie-finir': 'batterie-vieillit',
};

interface Passe { tour: number; option: string; type: TypeEvenement }
const passes = (etat: Etat): Passe[] => etat.historique.flatMap((b) => {
  const option = b.choix.evenement;
  const type = option ? TYPE_PAR_OPTION[option] : undefined;
  return option && type ? [{ tour: b.tour, option, type }] : [];
});
const aChoisi = (etat: Etat, option: string) => etat.historique.some((b) => b.choix.evenement === option);

interface Issue { id: string; titre: string; detail: string; effet: Partial<EffetEvenement> }
interface Scenario { titre: string; texte: string; issues: Issue[] }

/** Nombre entier lisible, avec espace insécable pour les milliers. */
const euros = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0€`;

/** « 8 ans », saison en cours comprise. */
const resteAJouer = (tour: number): string => {
  const ans = Math.ceil((40 - tour) / 2);
  return `${ans}\u00a0an${ans > 1 ? 's' : ''}`;
};

function scenario(type: TypeEvenement, etat: Etat): Scenario {
  const h = HYPOTHESES;
  const ete = etat.tour % 2 === 0;
  switch (type) {
    case 'canicule':
      return {
        titre: 'Canicule',
        texte: `Grand soleil, même si tes panneaux trop chauds produisent un peu moins bien. ${FOYERS[etat.foyer]?.sommeil[0]?.qui ?? 'La famille'} étouffe et dort mal.`,
        issues: [
          { id: 'canicule-clim', titre: 'Sortir la clim', detail: 'La maison est fraîche, mais la clim est gourmande le soir.',
            effet: { facteurProduction: h.productionCanicule, facteurConsoSoir: h.soirClim } },
          { id: 'canicule-ventilateur', titre: 'Acheter un ventilateur', detail: `${euros(h.coutVentilateur)}, très peu de courant, mais il fait encore chaud.`,
            effet: { facteurProduction: h.productionCanicule, facteurConsoSoir: h.soirVentilateur, cout: h.coutVentilateur } },
        ],
      };
    case 'hiver-gris':
      return {
        titre: 'Hiver gris',
        texte: 'Des semaines sous les nuages : tes panneaux produisent moins, et la maison est froide et sombre le soir.',
        issues: [
          { id: 'gris-film', titre: 'Isoler les fenêtres', detail: `Un film à ${euros(h.coutFilm)} pour l'hiver : plus chaud, moins de courant.`,
            effet: { facteurProduction: h.productionGris, facteurConsoSoir: h.soirFilm, cout: h.coutFilm } },
          { id: 'gris-rien', titre: 'Ne rien changer', detail: 'Rien à payer, mais on a froid, et on chauffe plus le soir.',
            effet: { facteurProduction: h.productionGris, facteurConsoSoir: h.soirGris } },
        ],
      };
    case 'hausse-prix':
      return {
        titre: 'Le courant augmente',
        texte: `Le prix du courant prend ${Math.round(h.hausse * 100)} % de plus, pour de bon. Chaque kWh acheté te coûte plus cher.`,
        issues: [
          { id: 'prix-veilles', titre: 'Couper les veilles', detail: `${euros(h.coutVeilles)} de multiprises, moins de courant le soir.`,
            effet: { hausseprix: h.hausse, facteurConsoSoir: h.soirVeilles, cout: h.coutVeilles } },
          { id: 'prix-laisser', titre: 'Laisser comme ça', detail: 'Malin si ta batterie couvre déjà tes soirées.',
            effet: { hausseprix: h.hausse } },
        ],
      };
    case 'panne': {
      const attendu = aChoisi(etat, 'panne-attendre');
      const cout = Math.round(DONNEES.coutOnduleur.valeur * etat.puissance * (attendu ? 1 - h.remiseDevis : 1));
      const bride = `${Math.round(h.productionPanne * 100)}\u00a0%`;
      return {
        titre: attendu ? 'Toujours en panne' : 'Onduleur en panne',
        texte: attendu
          ? `L'onduleur ne marche que par moments. En comparant les devis, tu as trouvé moins cher${ete ? ', et le soleil revient' : ''}.`
          : `L'onduleur rend le courant solaire utilisable à la maison. Il a lâché ${ete ? "en plein été" : "à l'entrée de l'hiver"}.`,
        issues: [
          { id: 'panne-reparer', titre: 'Le remplacer', detail: `${euros(cout)}, et tout repart dès ${ete ? 'cet été' : 'cet hiver'}.`, effet: { cout } },
          { id: 'panne-attendre', titre: attendu ? 'Attendre encore' : 'Comparer les devis',
            detail: attendu
              ? `Panneaux à ${bride} encore ${ete ? 'un été' : 'un hiver'}, sans autre remise.`
              : `Panneaux à ${bride} ${ete ? 'cet été' : 'cet hiver'}, puis environ ${euros(cout * h.remiseDevis)} de moins.`,
            effet: { facteurProduction: h.productionPanne } },
        ],
      };
    }
    case 'batterie-vieillit': {
      const cout = Math.round(DONNEES.coutBatterie.valeur * etat.batterieNeuve);
      const remplacer: Issue = {
        id: 'batterie-remplacer', titre: 'La remplacer', detail: `${euros(cout)}. Il reste ${resteAJouer(etat.tour)} pour la rembourser.`,
        effet: { batterieRemplacee: true, cout },
      };
      if (aChoisi(etat, 'batterie-garder')) {
        return {
          titre: 'Ta batterie lâche',
          texte: 'Tu as tiré dessus jusqu\'au bout : elle stocke maintenant moins de la moitié d\'avant.',
          issues: [remplacer, { id: 'batterie-finir', titre: 'Finir avec', detail: 'Rien à payer, mais 60 % de stockage en moins.',
            effet: { facteurBatterie: h.batterieLachee } }],
        };
      }
      return {
        titre: 'Ta batterie fatigue',
        texte: 'Après plus de 12 ans, elle garde moins de courant. Si tu continues à fond, elle peut lâcher d\'ici 3 ans.',
        issues: [
          remplacer,
          { id: 'batterie-menager', titre: 'La ménager', detail: '20 % de stockage en moins, mais elle tiendra.',
            effet: { facteurBatterie: h.batterieMenagee } },
          { id: 'batterie-garder', titre: 'Continuer à fond', detail: 'Rien ne change cette saison. Ensuite, elle peut lâcher.', effet: {} },
        ],
      };
    }
  }
}

function creer(type: TypeEvenement, etat: Etat): Evenement {
  const s = scenario(type, etat);
  const options: OptionEvenement[] = s.issues.map((i) => ({ id: i.id, titre: i.titre, detail: i.detail, cout: i.effet.cout ?? 0 }));
  return { type, titre: s.titre, texte: s.texte, options };
}

/** Âge moyen de la batterie en tours, pondéré par les kWh achetés à chaque date. */
function ageBatterie(etat: Etat): number {
  if (etat.batterieNeuve <= 0) return 0;
  const achetes = etat.historique.filter((b) => b.choix.achat === 'batterie');
  const kwhTours = achetes.reduce((s, b) => s + b.tour * KWH_PAR_ACHAT, 0);
  return etat.tour - kwhTours / etat.batterieNeuve;
}

/** Tire l'événement du tour etat.tour, avant les choix du joueur. */
export function tirerEvenement(etat: Etat, alea: () => number): Evenement | null {
  const t = etat.tour;
  if (t < PREMIER_TOUR || t >= 40) return null;
  const passe = passes(etat);
  const dernier = passe.at(-1);

  // Seule exception à « jamais deux de suite » : une panne non réparée est la même panne qui continue.
  if (dernier?.option === 'panne-attendre' && dernier.tour === t - 1) return creer('panne', etat);
  if (dernier && dernier.tour >= t - 1) return null;

  // La panne passe d'abord, et arrive toujours entre les années 11 et 13.
  if (t >= PANNE_DEBUT && !passe.some((p) => p.type === 'panne')) {
    return alea() < 1 / Math.max(1, PANNE_FIN + 1 - t) ? creer('panne', etat) : null;
  }

  // La batterie : une fois vers 12 à 15 ans, puis une seconde si elle a été poussée à fond.
  const batterie = passe.filter((p) => p.type === 'batterie-vieillit');
  const garde = batterie.find((p) => p.option === 'batterie-garder');
  if (etat.batterieNeuve > 0 && t <= 37) {
    if (batterie.length === 0 && ageBatterie(etat) >= AGE_BATTERIE && alea() < 0.4) return creer('batterie-vieillit', etat);
    if (batterie.length === 1 && garde && t - garde.tour >= 5 && alea() < 0.6) return creer('batterie-vieillit', etat);
  }

  const force = t - (dernier?.tour ?? PREMIER_TOUR - 1) > CALME_MAX;
  if (!force && alea() >= 0.2) return null;
  const hausses = passe.filter((p) => p.type === 'hausse-prix');
  const haussePossible = t >= 5 && hausses.length < 2 && t - (hausses.at(-1)?.tour ?? -99) >= 8;
  if (haussePossible && alea() < 0.4) return creer('hausse-prix', etat);
  const meteo: TypeEvenement = t % 2 === 0 ? 'canicule' : 'hiver-gris';
  // Pas la même météo extrême deux années de suite, sauf si la partie est trop calme.
  if (!force && passe.some((p) => p.type === meteo && t - p.tour <= 2)) return null;
  return creer(meteo, etat);
}

/** Effet de l'option choisie. Le coût est celui affiché au joueur, même si l'état a changé depuis. */
export function effetEvenement(etat: Etat, optionId: string): EffetEvenement {
  const type = TYPE_PAR_OPTION[optionId];
  if (!type) return { ...EFFET_NEUTRE };
  const issue = scenario(type, etat).issues.find((i) => i.id === optionId);
  const effet: EffetEvenement = { ...EFFET_NEUTRE, ...issue?.effet };
  const affichee = etat.evenement?.options.find((o) => o.id === optionId);
  if (affichee) effet.cout = affichee.cout;
  return effet;
}
