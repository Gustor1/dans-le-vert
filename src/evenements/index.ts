// Événements : tirage et effets. Fonctions pures, aucune dépendance à l'affichage.
// Tout le passé se lit dans etat.historique[i].choix.evenement (id de l'option choisie).
import { DONNEES } from '../donnees';
import { aVecu, ajouter, foyerDe } from '../moteur/foyers';
import { LIMITE_DETTE, PETITE_DEPENSE } from '../moteur/hypotheses';
import type { Etat, Evenement, FoyerId, OptionEvenement, Souche, TotauxEnergie, TypeEvenement } from '../moteur/types';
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
  /** Panneaux couverts de pollen et de poussière, le temps que la pluie les lave. */
  productionSale: 0.92,
  coutPerche: 20,
  /** Écart de prix entre un frigo courant et un modèle très sobre. */
  surcoutFrigo: 150,
  /** Le vendeur à la porte demande deux fois le prix d'un installateur. */
  facteurDemarcheur: 2,
  coutPlaid: 25,
  /** Batterie en promotion. */
  promo: 0.5,
  /** L'arbre a poussé : son ombre passe sur le toit l'après-midi. Les pertes réelles varient énormément. */
  ombre: 0.8,
} as const;

/** Âge (tours) à partir duquel la batterie fatigue : 12 ans. */
const AGE_BATTERIE = 24;
const PREMIER_TOUR = 3;
/** Tours calmes d'affilée avant un événement garanti. */
const CALME_MAX = 6;
/** L'onduleur lâche à partir de 10 ans, dans les 3 ans. Chaque visite d'entretien lui donne 2 ans de plus. */
const AGE_ONDULEUR = 20, ALEA_ONDULEUR = 5, TOURS_PAR_VISITE = 4;

interface Issue {
  id: string; titre: string; detail: string; effet?: Partial<EffetEvenement>;
  /** Ce que ça change, dit le soir ou quand les années reprennent. Sans point final. */
  suite?: string;
}
interface Scenario { titre: string; texte: string; issues: Issue[] }

/** Nombre entier lisible, avec espace insécable pour les milliers. */
const euros = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0€`;

/** « 8 ans », saison en cours comprise. */
const resteAJouer = (tour: number): string => {
  const ans = Math.ceil((40 - tour) / 2);
  return `${ans}\u00a0an${ans > 1 ? 's' : ''}`;
};

/** La journée type de l'été dernier : de quoi savoir si on a du soleil en trop. */
const dernierEte = (etat: Etat): TotauxEnergie | undefined => [...etat.historique].reverse().find((b) => b.saison === 'ete')?.jour;

function scenario(cle: string, etat: Etat): Scenario {
  const h = HYPOTHESES;
  const ete = etat.tour % 2 === 0;
  switch (cle) {
    case 'canicule': {
      const qui = foyerDe(etat.foyer).sommeil[0]?.qui ?? 'La famille', dejaClim = aVecu(etat.foyer, 'clim');
      return {
        titre: 'Canicule',
        texte: `Grand soleil, même si tes panneaux trop chauds produisent un peu moins bien. ${dejaClim ? `La nuit, clim éteinte, ${qui} dort mal` : `${qui} étouffe et dort mal`}.`,
        issues: [
          { id: 'canicule-clim', titre: dejaClim ? 'La clim, la nuit aussi' : 'Sortir la clim', detail: 'La maison est fraîche, mais la clim est gourmande le soir.',
            effet: { facteurProduction: h.productionCanicule, facteurConsoSoir: h.soirClim } },
          { id: 'canicule-ventilateur', titre: 'Acheter un ventilateur', detail: `${euros(h.coutVentilateur)}, très peu de courant, mais il fait encore chaud.`,
            effet: { facteurProduction: h.productionCanicule, facteurConsoSoir: h.soirVentilateur, cout: h.coutVentilateur } },
        ],
      };
    }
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
      const attendu = passes(etat).at(-1)?.option === 'panne-attendre';
      const cout = Math.round(DONNEES.coutOnduleur.valeur * etat.puissance * (attendu ? 1 - h.remiseDevis : 1));
      const bride = `${Math.round(h.productionPanne * 100)}\u00a0%`;
      return {
        titre: attendu ? 'Les devis sont là' : 'Onduleur en panne',
        texte: attendu
          ? `Une saison presque sans soleil, mais tu as trouvé moins cher : ${euros(DONNEES.coutOnduleur.valeur * etat.puissance * h.remiseDevis)} d'économie sur l'onduleur.`
          : `L'onduleur rend le courant solaire utilisable à la maison. Il a lâché ${ete ? "en plein été" : "à l'entrée de l'hiver"}.`,
        issues: [
          { id: 'panne-reparer', titre: 'Le remplacer', detail: `${euros(cout)}, et tout repart dès ${ete ? 'cet été' : 'cet hiver'}.`, effet: { cout, onduleurNeuf: true } },
          // On n'attend qu'une fois : au-delà, ce n'est plus un choix, c'est une partie gâchée.
          ...(attendu ? [] : [{ id: 'panne-attendre', titre: 'Comparer les devis',
            detail: `Panneaux à ${bride} ${ete ? 'cet été' : 'cet hiver'}, puis environ ${euros(cout * h.remiseDevis)} de moins.`,
            effet: { facteurProduction: h.productionPanne } }]),
        ],
      };
    }
    case 'batterie-vieillit': {
      const cout = Math.round(DONNEES.coutBatterie.valeur * etat.batterieNeuve);
      const remplacer: Issue = {
        id: 'batterie-remplacer', titre: 'La remplacer', detail: `${euros(cout)}. Il reste ${resteAJouer(etat.tour)} pour la rembourser.`,
        effet: { batterieRemplacee: true, cout },
      };
      if (passes(etat).some((p) => p.option === 'batterie-garder' && p.tour >= (etat.interne.batteriePose ?? 0))) {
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
    case 'salissure':
      return {
        titre: 'Panneaux sales',
        texte: 'Pollen et poussière : tes panneaux sont ternes et produisent un peu moins. D\'habitude, la pluie s\'en charge.',
        issues: [
          { id: 'sale-pluie', titre: 'Attendre la pluie', detail: 'Rien à payer, un peu de soleil perdu cette saison.', effet: { facteurProduction: h.productionSale },
            suite: 'La pluie a fini par laver tes panneaux : sur un toit en pente, elle suffit en général' },
          { id: 'sale-perche', titre: 'Nettoyer depuis le sol', detail: `Une perche et une éponge douce, ${euros(h.coutPerche)}. Jamais sur le toit.`, effet: { cout: h.coutPerche },
            suite: 'Perche, eau claire, panneaux froids, les pieds au sol : tes panneaux sont propres' },
          { id: 'sale-pro', titre: 'Appeler un professionnel', detail: `${euros(DONNEES.coutVisite.valeur)}. Impeccable, mais cher pour ${etat.panneaux} panneau${etat.panneaux > 1 ? 'x' : ''}.`, effet: { cout: DONNEES.coutVisite.valeur },
            suite: 'Tes panneaux brillent, mais ce nettoyage a coûté plus cher que le soleil qu\'il t\'a rendu' },
        ],
      };
    case 'grele': {
      const franchise = DONNEES.franchise.valeur;
      return {
        titre: 'Grêle sur le toit',
        texte: 'Un orage a brisé un de tes panneaux. L\'assurance de la maison le remplace, mais une partie reste à ta charge.',
        issues: [
          { id: 'grele-assurance', titre: 'Le faire remplacer', detail: `${euros(franchise)} de franchise. Il reste ${resteAJouer(etat.tour)} de soleil.`, effet: { cout: franchise },
            suite: 'Panneau remplacé par l\'assurance : pense à lui signaler tes panneaux dès la pose' },
          { id: 'grele-laisser', titre: 'Faire sans', detail: 'Rien à payer, mais un panneau de moins, pour toujours.', effet: { puissance: -KWC_PANNEAU },
            suite: 'Un panneau de moins sur le toit : ce soleil-là est perdu chaque année' },
        ],
      };
    }
    case 'demarcheur': {
      const juste = PACK.puissance * DONNEES.coutPanneaux.valeur;
      const cout = juste * h.facteurDemarcheur;
      return {
        titre: 'Un vendeur à la porte',
        texte: `« ${PACK.puissance / KWC_PANNEAU} panneaux haut de gamme, ${euros(cout)}. Votre facture divisée par deux ! Mais il faut signer ce soir. »`,
        issues: [
          { id: 'demarcheur-refuser', titre: 'Dire non', detail: 'Tu pourras comparer plusieurs devis, sans te presser.',
            suite: `Bien vu : chez un installateur du coin, les mêmes panneaux coûtent ${euros(juste)}` },
          { id: 'demarcheur-signer', titre: 'Signer ce soir', detail: 'Tout est posé tout de suite. Ce prix est-il le bon ?',
            effet: { cout, puissance: PACK.puissance },
            suite: `Le même matériel coûtait ${euros(juste)} chez un installateur, et tu avais 14 jours pour changer d'avis` },
        ],
      };
    }
    case 'promo': {
      const plein = PROMO_KWH * DONNEES.coutBatterie.valeur, cout = plein * h.promo;
      const vendu = dernierEte(etat)?.vendue ?? 0;
      return {
        titre: 'Batterie à moitié prix',
        texte: `« Ce mois-ci, ${PROMO_KWH} kWh de batterie de plus pour ${euros(cout)} au lieu de ${euros(plein)}, pose comprise. » Une affaire pour ta maison ?`,
        issues: [
          { id: 'promo-non', titre: 'Laisser passer', detail: vendu < 0.5 ? 'L\'été dernier, presque tout ton soleil a déjà servi.'
            : `L'été dernier, ${vendu.toFixed(1).replace('.0', '').replace('.', ',')} kWh de soleil par jour partaient au réseau.`,
            suite: 'Une batterie, même en promo, ne vaut que le soleil en trop qu\'elle peut garder' },
          { id: 'promo-oui', titre: 'En profiter', detail: `${euros(cout)}. Il reste ${resteAJouer(etat.tour)} pour la rembourser.`,
            effet: { cout, batterieAjoutee: PROMO_KWH }, suite: 'Même à moitié prix, ta nouvelle batterie ne rapporte que les jours où elle se remplit' },
        ],
      };
    }
    case 'arbre': {
      const cout = DONNEES.elagage.valeur, perte = `${Math.round((1 - h.ombre) * 100)} %`;
      const jour = dernierEte(etat), part = jour?.produite ? Math.round((100 * jour.vendue) / jour.produite) : 0;
      return {
        titre: 'Un arbre fait de l\'ombre',
        texte: `Il a bien poussé depuis la pose. L'après-midi, son ombre passe sur tes panneaux : environ ${perte} de soleil en moins, pour de bon.`,
        issues: [
          { id: 'arbre-tailler', titre: 'Le faire élaguer', detail: `${euros(cout)}. Tout ton soleil revient, pour ${resteAJouer(etat.tour)}.`, effet: { cout },
            suite: 'Le soleil est revenu sur ton toit : utilisé chez toi il vaut cher, vendu presque rien' },
          { id: 'arbre-laisser', titre: 'Garder l\'ombre', detail: part < 5 ? 'Rien à payer. Mais l\'été dernier, tu utilisais presque tout ton soleil.'
            : `Rien à payer. L'été dernier, ${part} % de ton soleil partaient au réseau.`, effet: { ombre: h.ombre },
            suite: `Tes panneaux produisent ${perte} de moins : tu perds surtout si ce soleil servait à la maison` },
        ],
      };
    }
    case 'ballon': {
      const ecart = DONNEES.coutThermo.valeur - DONNEES.coutBallon.valeur;
      return {
        titre: 'Le chauffe-eau fuit',
        texte: 'Il est trop vieux pour être réparé. Un modèle classique se rachète de toute façon, avec ou sans panneaux : il ne compte pas ici.',
        issues: [
          { id: 'ballon-classique', titre: 'Le même en neuf', detail: 'Rien de plus sur ton compte, et rien ne change.',
            suite: 'Nouveau chauffe-eau, mêmes habitudes : il consomme autant que l\'ancien' },
          { id: 'ballon-thermo', titre: 'Un modèle thermodynamique', detail: `${euros(ecart)} de plus, pour ${DONNEES.copThermo.valeur} fois moins de courant.`, effet: { cout: ecart, gestes: ['thermo'] },
            suite: `Ton nouveau chauffe-eau prend la chaleur de l'air : ${DONNEES.copThermo.valeur} fois moins de courant pour la même douche` },
        ],
      };
    }
    case 'thermo-use': {
      const ecart = DONNEES.coutThermo.valeur - DONNEES.coutBallon.valeur;
      return {
        titre: 'Le chauffe-eau économe lâche',
        texte: `Il a tenu ${DONNEES.dureeThermo.valeur} ans, c'est son âge. Un modèle classique se rachète de toute façon : seule la différence de prix compte ici.`,
        issues: [
          { id: 'thermo-classique', titre: 'Revenir à un classique', detail: `Rien de plus à payer, mais ${DONNEES.copThermo.valeur} fois plus de courant.`, effet: { retirer: 'thermo' },
            suite: 'Ton chauffe-eau redevient le plus gros appareil de la maison : son heure compte de nouveau beaucoup' },
          { id: 'thermo-neuf', titre: 'Reprendre un économe', detail: `${euros(ecart)}. Il reste ${resteAJouer(etat.tour)} pour le rembourser.`, effet: { cout: ecart },
            suite: 'Un bon achat au début ne l\'est plus à la fin : il manque des années pour le rembourser' },
        ],
      };
    }
    default: {
      const vie = VIE[cle];
      if (!vie) throw new Error(`Événement inconnu : ${cle}`);
      return vie;
    }
  }
}

const KWC_PANNEAU = 0.5, PROMO_KWH = 2;
/** Ce que propose le vendeur à la porte. */
const PACK = { puissance: 1 };

interface Vie extends Scenario {
  /** Ce qui change pour tout le monde, maison témoin comprise, dès que l'événement arrive. */
  faits?: readonly string[];
  /** Les bonnes heures ne sont plus les mêmes : le joueur repasse par ses réglages. */
  change?: boolean;
}
const pommeau = (id: string, qui: string): Issue => ({
  id, titre: 'Un pommeau économe', detail: `${euros(DONNEES.pommeau.valeur)}. Moins d'eau, moins de courant.`, effet: { cout: DONNEES.pommeau.valeur, gestes: ['pommeau'] },
  suite: `Avec le pommeau à ${euros(DONNEES.pommeau.valeur)}, ${qui}, et le chauffe-eau travaille bien moins`,
});
const linge = (qui: string): Issue[] => [
  { id: `linge-${qui}`, titre: 'Lave ton linge là-bas !', detail: `${qui} se débrouille.`, suite: 'Moins de lessives, moins de douches : la maison consomme moins, et ton soleil couvre une plus grande part' },
  { id: `sac-${qui}`, titre: 'Rapporte ton sac le week-end', detail: 'Plus de lessives, mais plus de visites.', effet: { gestes: ['linge'] }, suite: `${qui} rentre le week-end avec son sac de linge : à laver quand ton soleil est là` },
];

/** La vie de chaque famille. Prénoms et histoires inventés. */
const VIE: Record<string, Vie> = {
  // Nora, Paul et Lili
  tele: {
    titre: 'Paul travaille à la maison', faits: ['tele'],
    texte: 'Deux ou trois jours par semaine, Paul reste à la maison. Écran, café, repas chaud : on consomme plus en journée, quand ton soleil est là.',
    issues: [
      { id: 'tele-soir', titre: 'Garder le grand repas du soir', detail: 'Rien ne change dans la cuisine.', suite: 'Paul consomme en journée, au soleil, mais le four tourne toujours le soir, au prix fort' },
      { id: 'tele-midi', titre: 'Cuisiner à midi pour le soir', detail: 'Le four tourne au soleil. Le soir, on réchauffe.', effet: { gestes: ['grand-midi'] }, suite: 'Paul cuisine à midi : le four tourne aux heures de soleil, au lieu du courant cher du soir' },
    ],
  },
  bebe: {
    titre: 'Voilà Tom !', faits: ['bebe'], change: true,
    texte: 'Un bébé à la maison : un bain de plus, beaucoup de lessives, et une sieste de 13 h à 15 h. Gare à la machine !',
    issues: [
      { id: 'bebe-seche', titre: 'Tout au sèche-linge', detail: 'Vite fait, mais très gourmand.', suite: 'Le sèche-linge avale presque la moitié du courant de tes lessives' },
      { id: 'bebe-corde', titre: 'Étendre le linge', detail: 'Du temps en plus, du courant en moins.', effet: { gestes: ['corde'] }, suite: 'Le linge sèche sur le fil : presque la moitié du courant de tes lessives en moins' },
    ],
  },
  piscine: {
    titre: 'Et si on avait une piscine ?',
    texte: 'Lili en rêve. Le bassin est offert par les grands-parents, mais la pompe tourne tout l\'été.',
    issues: [
      { id: 'piscine-non', titre: 'Un tuyau d\'arrosage suffira', detail: 'Lili boude un peu.', suite: 'Pas de piscine, pas de pompe : ton soleil reste pour le reste de la maison' },
      { id: 'piscine-oui', titre: 'D\'accord pour la piscine', detail: 'La pompe tourne en journée, au soleil si tu en as assez.', effet: { gestes: ['piscine'] }, suite: 'La pompe tourne de 10 h à 18 h : avec assez de panneaux, c\'est surtout ton soleil qui la fait marcher' },
    ],
  },
  ado: {
    titre: 'Lili est une ado', faits: ['ado'], change: true,
    texte: 'Des douches de quinze minutes, des écrans le soir, et elle se couche plus tard. Le chauffe-eau ne suit plus.',
    issues: [
      { id: 'ado-rien', titre: 'Laisser couler', detail: 'Lili est contente. Les autres guettent l\'eau chaude.', suite: 'Une douche de quinze minutes vide une bonne partie du ballon : surveille l\'eau des autres' },
      pommeau('ado-pommeau', 'Lili garde ses longues douches'),
    ],
  },
  'depart-lili': { titre: 'Lili part étudier', faits: ['depart-lili'], change: true, texte: 'Sa chambre est vide. Moins de douches, moins d\'écrans, moins de lessives.', issues: linge('Lili') },
  // Josette et Marcel
  petits: {
    titre: 'Les petits-enfants arrivent', faits: ['petits'],
    texte: 'Tous les mercredis et pendant les vacances, la maison est pleine, surtout en journée.',
    issues: [
      { id: 'petits-picnic', titre: 'Pique-nique au jardin', detail: 'Rien à allumer.', suite: 'Du monde à la maison en journée : ton soleil sert tout de suite, au lieu d\'être vendu presque rien' },
      { id: 'petits-gateaux', titre: 'Atelier gâteaux', detail: 'Le four chauffe vers midi. Josette est aux anges.', effet: { gestes: ['four'] }, suite: 'Le four tourne vers midi : c\'est l\'heure où ton soleil est le plus fort' },
    ],
  },
  atelier: {
    titre: 'Marcel se met au bricolage',
    texte: 'Scie, ponceuse, établi éclairé : il y passe ses journées. Quand le laisse-t-on faire ?',
    issues: [
      { id: 'atelier-soir', titre: 'Le soir, au calme', detail: 'C\'est son moment préféré.', effet: { gestes: ['atelier-soir'] }, suite: 'La ponceuse tourne le soir : du courant acheté au prix fort, sauf si ta batterie est pleine' },
      { id: 'atelier-jour', titre: 'L\'après-midi', detail: 'Au soleil, mais il doit changer ses habitudes.', effet: { gestes: ['atelier-jour'] }, suite: 'La ponceuse tourne l\'après-midi, avec ton soleil : le même plaisir, presque gratuit en été' },
    ],
  },
  radiateur: {
    titre: 'Josette a froid',
    texte: 'L\'après-midi, elle grelotte dans son fauteuil. Tes panneaux, eux, produisent peu en hiver.',
    issues: [
      { id: 'froid-plaid', titre: 'Plaid et joints aux fenêtres', detail: `${euros(HYPOTHESES.coutPlaid)}. Moins de courants d'air.`, effet: { cout: HYPOTHESES.coutPlaid }, suite: 'Le courant qui coûte le moins cher, c\'est celui dont on n\'a pas besoin : Josette a chaud sous son plaid' },
      { id: 'froid-radiateur', titre: 'Un radiateur électrique', detail: 'Il chauffe tous les après-midi d\'hiver.', effet: { gestes: ['radiateur'] }, suite: 'Un radiateur tourne surtout quand tes panneaux produisent peu : presque tout est acheté' },
    ],
  },
  claire: {
    titre: 'Claire revient à la maison', faits: ['claire'], change: true,
    texte: 'Leur fille s\'installe quelque temps : une douche de plus chaque matin, des soirées animées, plus de lessives.',
    issues: [
      { id: 'claire-rien', titre: 'Fais comme chez toi', detail: 'Rien à changer, sauf peut-être l\'heure du chauffe-eau.', suite: 'Une douche de plus chaque matin : vérifie que l\'eau reste chaude pour tout le monde' },
      pommeau('claire-pommeau', 'il reste de l\'eau chaude pour tous'),
    ],
  },
  'depart-claire': {
    titre: 'Claire a trouvé un logement', faits: ['depart-claire'], change: true, texte: 'La maison redevient calme : moins de douches, moins de lessives.',
    issues: [{ id: 'claire-salut', titre: 'Bonne route, Claire !', detail: 'Revois tes heures si besoin.', suite: 'La maison consomme moins : tes panneaux et ta batterie ont moins à couvrir' }],
  },
  // Awa, Moussa et Inès
  jeux: {
    titre: 'Un ordinateur de jeu',
    texte: 'Moussa s\'est offert une grosse machine de jeu. Elle est très gourmande, et il y joue des heures.',
    issues: [
      { id: 'jeux-soir', titre: 'Le soir, avec ses amis', detail: 'Tout le monde est en ligne à ce moment-là.', effet: { gestes: ['jeux-soir'] }, suite: 'Moussa joue le soir : du courant acheté au prix fort, sauf ce que ta batterie a gardé' },
      { id: 'jeux-jour', titre: 'L\'après-midi, après les cours', detail: 'Avec le soleil, mais sans ses amis.', effet: { gestes: ['jeux-jour'] }, suite: 'Moussa joue l\'après-midi : ton soleil fait tourner son ordinateur' },
    ],
  },
  jour: {
    titre: 'Awa passe de jour', faits: ['jour'], change: true,
    texte: 'Fini les nuits à l\'hôpital ! Elle dort la nuit et part la journée, avec la voiture. Tes anciennes heures ne vont plus.',
    issues: [{ id: 'jour-ok', titre: 'On revoit nos heures', detail: 'La journée est libre pour la machine.', suite: 'Awa dort la nuit : la machine de midi ne réveille plus personne, celle de la nuit, si' }],
  },
  binta: {
    titre: 'Mamie Binta s\'installe', faits: ['binta'], change: true,
    texte: 'Elle est à la maison toute la journée. Elle aime la télé, le thé chaud, et elle a toujours froid.',
    issues: [
      { id: 'binta-plaid', titre: 'Plaid et joints aux fenêtres', detail: `${euros(HYPOTHESES.coutPlaid)}. Moins de courants d'air.`, effet: { cout: HYPOTHESES.coutPlaid }, suite: 'Binta est au chaud, et elle consomme surtout en journée, quand ton soleil est là' },
      { id: 'binta-radiateur', titre: 'Un radiateur électrique', detail: 'Il chauffe tous les après-midi d\'hiver.', effet: { gestes: ['radiateur'] }, suite: 'Un radiateur tourne surtout quand tes panneaux produisent peu : presque tout est acheté' },
    ],
  },
  douches: {
    titre: 'Des douches interminables',
    texte: 'Entre Inès et Moussa, le ballon se vide deux fois par jour. Le chauffe-eau est le plus gros appareil de la maison.',
    issues: [
      { id: 'douches-rien', titre: 'Laisser couler', detail: 'Personne ne râle, sauf le compteur.', suite: 'Chauffer l\'eau reste ta plus grosse dépense de courant : son heure compte beaucoup' },
      pommeau('douches-pommeau', 'chacun garde ses longues douches'),
    ],
  },
  'depart-moussa': { titre: 'Moussa prend un studio', faits: ['depart-moussa'], change: true, texte: 'Apprentissage dans une autre ville. Moins de douches, moins d\'écrans, moins de lessives.', issues: linge('Moussa') },
  // pour tous
  clim: {
    titre: 'Et si on prenait une clim ?',
    texte: 'Les étés sont de plus en plus chauds. L\'appareil se paierait à part : ici, on ne compte que son courant.',
    issues: [
      { id: 'clim-volets', titre: 'Fermer les volets', detail: 'Fenêtres ouvertes la nuit. Il fait quand même chaud.', suite: 'Volets fermés le jour, fenêtres ouvertes la nuit : de la fraîcheur gagnée sans un kWh' },
      { id: 'clim-oui', titre: 'Installer une clim', detail: 'Elle tourne l\'été, de 13 h à 22 h.', effet: { gestes: ['clim'] }, suite: 'La clim tourne quand il fait beau : ton soleil la paie l\'après-midi, le réseau prend le relais le soir' },
    ],
  },
  velo: {
    titre: 'Des vélos électriques',
    texte: 'La famille s\'est offert des vélos électriques. Leur prix ne compte pas ici. Vont-ils remplacer un peu la voiture ?',
    issues: [
      { id: 'velo-dimanche', titre: 'Pour les balades', detail: 'Le dimanche, pour le plaisir.', suite: 'Recharger un vélo électrique coûte quelques centimes : ta facture ne bouge pas' },
      { id: 'velo-trajets', titre: 'Pour les petits trajets', detail: 'La voiture sort moins, mais il faut pédaler.', effet: { gestes: ['velo'] }, suite: 'Pour un même trajet, le vélo consomme environ 20 fois moins que la voiture : ta recharge fond' },
    ],
  },
  frigo: {
    titre: 'Le frigo rend l\'âme', faits: ['frigo-neuf'],
    texte: 'Il tourne jour et nuit : c\'est l\'appareil le plus régulier de la maison. Un modèle courant se rachète de toute façon, il ne compte pas ici.',
    issues: [
      { id: 'frigo-courant', titre: 'Un modèle courant', detail: 'Rien de plus sur ton compte.', suite: 'Même ordinaire, un frigo neuf consomme moins que l\'ancien, jour et nuit' },
      { id: 'frigo-sobre', titre: 'Un modèle très sobre', detail: `${euros(HYPOTHESES.surcoutFrigo)} de plus, deux fois moins de courant.`, effet: { cout: HYPOTHESES.surcoutFrigo, gestes: ['frigo-sobre'] }, suite: 'Ton frigo très sobre consomme deux fois moins, jour et nuit, même quand il n\'y a pas de soleil' },
      { id: 'frigo-garage', titre: 'Courant, et le vieux au garage', detail: 'Réparé par un voisin, pour les boissons.', effet: { gestes: ['frigo2'] }, suite: `Le vieux frigo du garage avale ${DONNEES.frigo.valeur} kWh par an, pour quelques bouteilles fraîches` },
    ],
  },
};

interface Rendez { cle: string; tour: number; ete?: boolean }
/** Quand la vie frappe à la porte : à partir de ce tour, dans l'année qui suit. */
const CALENDRIER: Record<Souche, readonly Rendez[]> = {
  martin: [{ cle: 'bebe', tour: 8 }, { cle: 'ado', tour: 18 }, { cle: 'ballon', tour: 24 }, { cle: 'depart-lili', tour: 30 }],
  weber: [{ cle: 'claire', tour: 18 }, { cle: 'ballon', tour: 24 }, { cle: 'depart-claire', tour: 30 }],
  diallo: [{ cle: 'jour', tour: 8 }, { cle: 'binta', tour: 14 }, { cle: 'douches', tour: 18 }, { cle: 'ballon', tour: 24 }, { cle: 'depart-moussa', tour: 29 }],
};
/** Ces histoires-là changent de date d'une partie à l'autre, et une seule des COMMUNES arrive par partie. */
const LIBRES: Record<Souche, { cles: readonly string[]; tours: readonly number[] }> = {
  martin: { cles: ['tele', 'piscine'], tours: [5, 11, 14] },
  weber: { cles: ['petits', 'atelier', 'radiateur'], tours: [5, 8, 11, 13] },
  diallo: { cles: ['jeux'], tours: [5, 11] },
};
const COMMUNES = ['frigo', 'clim', 'velo'] as const;
const SAISON_DE: Record<string, boolean> = { piscine: true, clim: true, radiateur: false };

/** Un entier entre 0 et n - 1, propre à cette partie. */
const tirage = (graine: number, sel: number, n: number): number => {
  let x = Math.imul((graine | 0) ^ Math.imul(sel, 0x9e3779b1), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) % n;
};
const calendriers = new Map<string, readonly Rendez[]>();
function calendrier(souche: Souche, graine: number): readonly Rendez[] {
  const cle = `${souche}${graine}`;
  let c = calendriers.get(cle);
  if (!c) {
    const { cles, tours } = LIBRES[souche];
    const commune = COMMUNES[tirage(graine, 1, COMMUNES.length)]!;
    const l: string[] = [...cles, commune];
    for (let i = l.length - 1; i > 0; i--) { const k = tirage(graine, 1 + i, i + 1); [l[i], l[k]] = [l[k]!, l[i]!]; }
    // Les vélos remplacent la voiture : ils attendent qu'elle soit là.
    const v = l.indexOf('velo'), tard = tours.indexOf(11);
    if (v >= 0 && v < tard) [l[v], l[tard]] = [l[tard]!, l[v]!];
    c = [...CALENDRIER[souche], ...l.map((x, i): Rendez => ({ cle: x, tour: tours[i]!, ete: SAISON_DE[x] }))].sort((a, b) => a.tour - b.tour);
    if (calendriers.size > 500) calendriers.clear();
    calendriers.set(cle, c);
  }
  return c;
}

const OPTIONS_SCENARIOS: Record<string, readonly string[]> = {
  canicule: ['canicule-clim', 'canicule-ventilateur'], 'hiver-gris': ['gris-film', 'gris-rien'], 'hausse-prix': ['prix-veilles', 'prix-laisser'],
  panne: ['panne-reparer', 'panne-attendre'], 'batterie-vieillit': ['batterie-remplacer', 'batterie-menager', 'batterie-garder', 'batterie-finir'],
  salissure: ['sale-pluie', 'sale-perche', 'sale-pro'], grele: ['grele-assurance', 'grele-laisser'],
  promo: ['promo-non', 'promo-oui'], arbre: ['arbre-tailler', 'arbre-laisser'],
  demarcheur: ['demarcheur-refuser', 'demarcheur-signer'], ballon: ['ballon-classique', 'ballon-thermo'], 'thermo-use': ['thermo-classique', 'thermo-neuf'],
  ...Object.fromEntries(Object.entries(VIE).map(([cle, v]) => [cle, v.issues.map((i) => i.id)])),
};
const CLE_PAR_OPTION = new Map(Object.entries(OPTIONS_SCENARIOS).flatMap(([cle, ids]) => ids.map((id) => [id, cle] as const)));
const typeDe = (cle: string): TypeEvenement => (cle in VIE ? 'vie' : cle === 'ballon' || cle === 'thermo-use' ? 'chauffe-eau' : cle === 'arbre' ? 'ombre' : cle as TypeEvenement);

interface Passe { tour: number; option: string; cle: string }
const passes = (etat: Etat): Passe[] => etat.historique.flatMap((b) => {
  const option = b.choix.evenement;
  const cle = option ? CLE_PAR_OPTION.get(option) : undefined;
  return option && cle ? [{ tour: b.tour, option, cle }] : [];
});

/** La banque prête toujours pour réparer : sans ça, une panne ne finirait jamais. */
const URGENCES: readonly string[] = ['panne-reparer', 'grele-assurance'];
const abordable = (etat: Etat, cout: number): boolean => etat.compte - cout >= LIMITE_DETTE;

function creer(cle: string, etat: Etat): Evenement {
  // La vie a déjà changé quand on la raconte : l'âge du bébé, la place de la voiture...
  const s = scenario(cle, etat);
  const options: OptionEvenement[] = s.issues.map((i) => {
    const cout = i.effet?.cout ?? 0;
    const refuse = cout > PETITE_DEPENSE && etat.compte - cout < LIMITE_DETTE && !URGENCES.includes(i.id);
    return { id: i.id, titre: i.titre, detail: i.detail, cout, ...(refuse ? { refus: `Trop de dettes : la banque s'arrête à −\u00a0${euros(-LIMITE_DETTE)}.` } : {}) };
  });
  return { type: typeDe(cle), cle, change: VIE[cle]?.change ?? false, titre: s.titre, texte: s.texte, options };
}
/** La famille après les faits de cet événement, avant toute réponse. */
export const vivre = (foyer: FoyerId, e: Evenement | null): FoyerId => ajouter(foyer, ...((e && VIE[e.cle]?.faits) ?? []));

/** Le tour où le chauffe-eau économe en service a été posé. */
const poseThermo = (etat: Etat): number =>
  [...etat.historique].reverse().find((b) => b.choix.achats.includes('thermo') || b.choix.evenement === 'ballon-thermo' || b.choix.evenement === 'thermo-neuf')?.tour ?? etat.tour;
const visites = (etat: Etat): number => etat.historique.filter((b) => b.tour >= etat.onduleurPose && b.choix.achats.includes('visite')).length;
/** Âge (tours) auquel l'onduleur commence à être fragile. */
export const ageFragile = (etat: Etat): number => AGE_ONDULEUR + TOURS_PAR_VISITE * visites(etat);

/** Tire l'événement du tour etat.tour, avant les choix du joueur. */
export function tirerEvenement(etat: Etat, alea: () => number): Evenement | null {
  const t = etat.tour;
  if (t < PREMIER_TOUR || t >= 40) return null;
  const passe = passes(etat);
  const dernier = passe.at(-1);
  const fois = (cle: string): Passe[] => passe.filter((p) => p.cle === cle);
  const ete = t % 2 === 0;
  // Exception à « jamais deux de suite » : une panne non réparée est la même panne qui continue.
  if (dernier?.option === 'panne-attendre' && dernier.tour === t - 1) return creer('panne', etat);

  // La vie de la famille : dans l'année prévue, et sans faute à la fin.
  const vie = calendrier(foyerDe(etat.foyer).souche, etat.graine).find((v) =>
    t >= v.tour && t < v.tour + 6 && fois(v.cle).length === 0 && (v.ete === undefined || v.ete === ete) && !(v.cle === 'ballon' && aVecu(etat.foyer, 'thermo')));
  if (vie && (t >= vie.tour + 2 || (dernier?.tour !== t - 1 && alea() < 0.5))) return creer(vie.cle, etat);
  if (dernier && dernier.tour >= t - 1) return null;

  // Le matériel qui vieillit.
  const age = t - etat.onduleurPose, fragile = ageFragile(etat);
  if (age >= fragile && alea() < 1 / Math.max(1, fragile + ALEA_ONDULEUR + 1 - age)) return creer('panne', etat);
  const pose = etat.interne.batteriePose ?? 0;
  const batterie = fois('batterie-vieillit').filter((p) => p.tour >= pose);
  const garde = batterie.find((p) => p.option === 'batterie-garder');
  if (etat.batterieNeuve > 0 && t <= 37) {
    if (batterie.length === 0 && t - pose >= AGE_BATTERIE && alea() < 0.4) return creer('batterie-vieillit', etat);
    if (batterie.length === 1 && garde && t - garde.tour >= 5 && alea() < 0.6) return creer('batterie-vieillit', etat);
  }

  if (aVecu(etat.foyer, 'thermo') && t - poseThermo(etat) >= DONNEES.dureeThermo.valeur * 2) return creer('thermo-use', etat);

  // Les surprises.
  if (t >= 6 && t <= 16 && fois('demarcheur').length === 0 && etat.puissance + PACK.puissance <= 6
    && abordable(etat, PACK.puissance * DONNEES.coutPanneaux.valeur * HYPOTHESES.facteurDemarcheur) && alea() < 0.3) return creer('demarcheur', etat);
  // Deux occasions dont la bonne réponse dépend du toit et de ce que la maison en fait.
  if (t >= 9 && t <= 28 && fois('arbre').length === 0 && etat.puissance >= 1 && alea() < 0.15) return creer('arbre', etat);
  if (t >= 8 && t <= 26 && fois('promo').length === 0 && etat.batterieNeuve + PROMO_KWH <= 10
    && abordable(etat, PROMO_KWH * DONNEES.coutBatterie.valeur * HYPOTHESES.promo) && alea() < 0.12) return creer('promo', etat);
  if (ete && t >= 12) {
    if (fois('grele').length === 0 && etat.puissance >= 1 && t <= 34 && alea() < 0.12) return creer('grele', etat);
    if (fois('salissure').length < 2 && t - (fois('salissure').at(-1)?.tour ?? -99) >= 8 && t - (etat.visite ?? -99) > 4 && alea() < 0.2) return creer('salissure', etat);
  }
  const force = t - (dernier?.tour ?? PREMIER_TOUR - 1) > CALME_MAX;
  if (!force && alea() >= 0.25) return null;
  const hausses = fois('hausse-prix');
  const haussePossible = t >= 5 && hausses.length < 2 && t - (hausses.at(-1)?.tour ?? -99) >= 8;
  if (haussePossible && alea() < 0.4) return creer('hausse-prix', etat);
  const meteo = ete ? 'canicule' : 'hiver-gris';
  // Pas la même météo extrême deux années de suite, sauf si la partie est trop calme.
  if (!force && passe.some((p) => p.cle === meteo && t - p.tour <= 2)) return null;
  return creer(meteo, etat);
}

const issue = (etat: Etat, optionId: string): Issue | undefined => {
  const cle = CLE_PAR_OPTION.get(optionId);
  return cle ? scenario(cle, etat).issues.find((i) => i.id === optionId) : undefined;
};
/** Effet de l'option choisie. Le coût est celui affiché au joueur, même si l'état a changé depuis. */
export function effetEvenement(etat: Etat, optionId: string): EffetEvenement {
  const effet: EffetEvenement = { ...EFFET_NEUTRE, ...issue(etat, optionId)?.effet };
  const affichee = etat.evenement?.options.find((o) => o.id === optionId);
  if (affichee) effet.cout = affichee.cout;
  return effet;
}
/** Ce que la réponse change, en une phrase sans point final. Null pour les événements que le bilan chiffre lui-même. */
export const suiteEvenement = (etat: Etat, optionId: string): string | null => issue(etat, optionId)?.suite ?? null;
