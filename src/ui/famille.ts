// La famille, assise au bord du toit : trois têtes qui réagissent en direct aux heures choisies.
// Qui dort, qui a eu l'eau tiède, ce que ça coûte en moral : tout vient du moteur. Ici, on dessine et on fait parler.
import './famille.css';
import {
  CONFORT_EVENEMENT, aVecu, foyerDe, soucheDe, bruit, confort, confortAppareils, douchesDuJour, empechement, humeur, moralSuivant,
  type Appareil, type Bilan, type Douche, type Etat, type FoyerId, type Heure, type Humeur, type Saison, type Souche,
} from '../moteur';
import { txt } from './format';

type Prenom = 'lili' | 'paul' | 'nora' | 'josette' | 'marcel' | 'filou' | 'awa' | 'moussa' | 'ines' | 'tom' | 'claire' | 'binta';
type Personne = Exclude<Prenom, 'filou'>;
type Mine = 'joie' | 'bien' | 'bof' | 'mal';
type Moment = 'nuit' | 'matin' | 'jour' | 'soir';
/** Une réplique et celui qui la dit. Filou ne parle pas : on raconte ce qu'il fait.
 *  La troisième case nomme ce qui la rend fausse : « tele » pour « Personne à la maison ». */
type Ligne = readonly [Prenom, string, string?];

const MINES: readonly Mine[] = ['mal', 'bof', 'bien', 'joie'];
const NOMS: Record<Prenom, string> = {
  lili: 'Lili', paul: 'Paul', nora: 'Nora', josette: 'Josette', marcel: 'Marcel', filou: 'Filou', awa: 'Awa', moussa: 'Moussa', ines: 'Inès', tom: 'Tom', claire: 'Claire', binta: 'Binta',
};
/** Ceux qui vivent là en ce moment. Filou est toujours chez les Weber. */
const tetesDe = (foyer: FoyerId): Prenom[] => [...foyerDe(foyer).gens.map(prenom), ...(soucheDe(foyer) === 'weber' ? ['filou' as const] : [])];
const prenom = (nom: string): Personne => (Object.keys(NOMS) as Prenom[]).find((q) => NOMS[q] === nom) as Personne;
export const MOTS: Record<Humeur, string> = { forme: 'en forme', bien: 'ça va', fatigue: 'fatiguée', bout: 'à bout' };

/** Réveillé juste avant le réveil : ça râle à peine. */
const UN_PEU_TOT = ['C\'est un peu tôt, mais j\'allais me lever.', 'Réveil avant l\'heure. Ça passe encore.', 'La machine sonne avant mon réveil. Bof.'];

/* ---------- Ce que chacun dit de ce qui lui arrive ---------- */
type Vecu = 'gene' | 'reveil' | Douche['eau'] | 'refus';
const VECU: Record<Personne, Record<Vecu, readonly string[]>> = {
  lili: {
    gene: ['J\'entends un peu la machine de mon lit.', 'Chut, la machine ! Je veux faire dodo.'],
    reveil: ['Le bruit me réveille. Je dors mal…', 'Ça fait vroum sous mon lit ! J\'ai sommeil…'],
    chaude: ['Mon bain est tout chaud, avec la mousse !', 'Bain bien chaud, mon canard est content !'],
    tiede: ['Mon bain est tiède, même mon canard râle.', 'Mon bain est tiède, je sors tout de suite !'],
    froide: ['Mon bain est froid ! Je reste sale, tant pis.', 'Brrr, un bain de pingouin !'],
    refus: ['Non non non ! Pas à cette heure-là !'],
  },
  paul: {
    gene: ['J\'entends la machine, je dors d\'une oreille.', 'Un peu de bruit. Hop, l\'oreiller sur la tête.'],
    reveil: ['La machine m\'a tenu éveillé. Un café, vite !', 'Qui essore à cette heure ? Ah, c\'est nous.'],
    chaude: ['Douche bien chaude au réveil !', 'Eau chaude matin et soir, la belle vie.'],
    tiede: ['Ma douche du matin est tiède. Bof.', 'Douche tiède : je chante moins longtemps.'],
    froide: ['Douche froide au réveil, brrr !', 'Douche glacée ! Au moins, je suis réveillé.'],
    refus: ['Là, non. On est trop fatigués.'],
  },
  nora: {
    gene: ['J\'entends la machine, je m\'endors mal.'],
    reveil: ['Nuit hachée par la machine. Et j\'ai réunion !'],
    chaude: ['Ma douche est chaude, le bain de Lili aussi.', 'De l\'eau chaude pour tout le monde, ouf !'],
    tiede: ['Paul est passé avant, ma douche est tiède !', 'Douche tiède… je me dépêche, du coup.'],
    froide: ['Plus d\'eau chaude pour moi ? Sérieusement ?', 'Douche froide avant le travail, non merci !'],
    refus: ['Stop. Pas à cette heure-là, on n\'en peut plus.'],
  },
  josette: {
    gene: ['Ce bruit dans le noir, je n\'aime pas trop.', 'La machine tourne, je relis un chapitre.'],
    reveil: ['Réveillée par l\'essorage ! Quelle nuit…', 'Je compte les essorages, pas les moutons.'],
    chaude: ['Ma douche est bien chaude, quel délice !', 'De l\'eau chaude pour nous deux, parfait.'],
    tiede: ['Ma douche est tiède, je garde mon gilet.', 'Tiède… Marcel, laisse-moi un peu d\'eau !'],
    froide: ['De l\'eau glacée ! Vite, ma robe de chambre !', 'Douche froide ? Très peu pour moi !'],
    refus: ['Ah non, pas à cette heure-là !'],
  },
  marcel: {
    gene: ['La machine grignote un bout de ma sieste.', 'Un peu de bruit, et ma sieste raccourcit.'],
    reveil: ['Ma sieste ! On ne touche pas à ma sieste !', 'Impossible de fermer l\'œil après le dessert.'],
    chaude: ['Douche chaude après la balade, un bonheur.', 'Eau chaude matin et soir, rien à redire.'],
    tiede: ['Josette, tu as vidé le ballon ? C\'est tiède !', 'Douche tiède. J\'ai connu mieux.'],
    froide: ['C\'est glacé ! Je me lave au gant, tant pis.', 'Douche froide : ma moustache a gelé !'],
    refus: ['Cette heure-là ? C\'est non, point final.'],
  },
  awa: {
    gene: ['La machine rogne un bout de mon sommeil.', 'Encore un petit peu de silence, par pitié…'],
    reveil: ['Je dors le jour, moi ! La machine me réveille.', 'Après ma garde, cette machine… pitié !'],
    chaude: ['Une douche chaude après ma garde, enfin !', 'De l\'eau chaude même après les ados, miracle !'],
    tiede: ['Ma douche d\'après garde est tiède. Dommage.', 'Tiède… Inès, tu y es restée combien de temps ?'],
    froide: ['Douche froide après une nuit à l\'hôpital !', 'Toute la nuit debout, et l\'eau est glacée…'],
    refus: ['Non. Là, j\'ai vraiment besoin de repos.'],
  },
  moussa: {
    gene: ['Même avec mon casque, j\'entends un peu.'],
    reveil: ['La machine me réveille, et j\'ai cours !'],
    chaude: ['Douche chaude après le sport, nickel !', 'Eau chaude matin et soir, je valide.'],
    tiede: ['Tiède ! Je passe toujours dernier…', 'Douche tiède après l\'entraînement, bof.'],
    froide: ['Glacée ! Je sens le sport jusqu\'à demain.', 'Douche froide : même les pros disent non.'],
    refus: ['Ah non, pas cette heure-là, abusé !'],
  },
  ines: {
    gene: ['La machine mange un bout de ma nuit.', 'J\'entends l\'essorage à travers mon oreiller.'],
    reveil: ['J\'ai contrôle demain et la machine hurle !', 'Réveillée par l\'essorage… j\'ai une tête, là !'],
    chaude: ['Douche chaude, j\'ai le temps de chanter !', 'Eau chaude pour tous, même pour Moussa !'],
    tiede: ['C\'est tiède ! Et mes cheveux, alors ?', 'Douche tiède, concert annulé.'],
    froide: ['Froide ! Je vais au collège en bonnet !', 'Glacée ! J\'ai crié, désolée les voisins.'],
    refus: ['Euh, non. Vraiment pas cette heure-là.'],
  },
  tom: {
    gene: ['Tom gigote dans son lit, la machine gronde.'],
    reveil: ['Ouiiin ! (La machine a réveillé Tom.)', 'Ouin ! (Adieu la sieste.)'],
    chaude: ['Splash ! (Tom adore son bain chaud.)', 'Areuh ! (Le bain est parfait.)'],
    tiede: ['Beuh. (Le bain de Tom est tiède.)'],
    froide: ['Ouiiin ! (Le bain de Tom est froid.)'],
    refus: ['Ouin ! (Ça veut dire non.)'],
  },
  claire: {
    gene: ['J\'entends la machine, comme quand j\'avais dix ans.'],
    reveil: ['La machine m\'a réveillée, et je travaille tôt !'],
    chaude: ['Douche bien chaude avant le travail, merci !'],
    tiede: ['Tiède… on est trois sur le même ballon.'],
    froide: ['Glacée ! Papa, tu as tout pris ?'],
    refus: ['Non, vraiment, pas à cette heure-là.'],
  },
  binta: {
    gene: ['Cette machine parle trop près de mon lit.'],
    reveil: ['Au pays, le coq réveille mieux que ça.'],
    chaude: ['De l\'eau bien chaude. Dieu merci !'],
    tiede: ['Elle est tiède, cette eau. Mes os la sentent.'],
    froide: ['Glacée ! Vous voulez ma mort ?'],
    refus: ['Non. Et on ne discute pas avec Mamie.'],
  },
};
/** Les mêmes, quelques années ou un nouveau métier plus tard. */
const PLUS_TARD: Partial<Record<Personne, { quand: string; vecu: Record<Vecu, readonly string[]> }>> = {
  lili: {
    quand: 'ado', vecu: {
      gene: ['J\'entends la machine à travers mon casque.'],
      reveil: ['Sérieux, une machine à cette heure ?', 'J\'ai cours demain et ça essore…'],
      chaude: ['Quinze minutes d\'eau chaude, le bonheur.', 'Douche parfaite, j\'ai fait tout l\'album.'],
      tiede: ['C\'est tiède, là ! Qui est passé avant moi ?'],
      froide: ['De l\'eau froide ? J\'ai du shampoing partout !'],
      refus: ['Ah non. Même pas en rêve.'],
    },
  },
  awa: {
    quand: 'jour', vecu: {
      gene: ['J\'entends la machine, je m\'endors mal.'],
      reveil: ['Je dors la nuit, maintenant. Enfin, j\'essaie !', 'Réveillée par l\'essorage, et je pars tôt…'],
      chaude: ['Douche chaude avant de partir, parfait !'],
      tiede: ['Tiède avant le travail. On fera vite.'],
      froide: ['De l\'eau glacée avant le travail, non !'],
      refus: ['Non. J\'ai vraiment besoin de repos.'],
    },
  },
};
const vecuDe = (q: Personne, foyer: FoyerId): Record<Vecu, readonly string[]> => {
  const tard = PLUS_TARD[q];
  return tard && aVecu(foyer, tard.quand) ? tard.vecu : VECU[q];
};

interface Repliques {
  /** machine qui ne réveille personne */
  calme: Record<Exclude<Moment, 'nuit'>, readonly Ligne[]>;
  voiture: Record<Moment, readonly Ligne[]>;
  absente: readonly Ligne[];
  evenement: Record<string, Ligne>;
  humeur: Record<Humeur, readonly Ligne[]>;
  pilotage: readonly Ligne[];
  vert: readonly Ligne[];
}
const DIT: Record<Souche, Repliques> = {
  martin: {
    calme: {
      matin: [['lili', 'On est tous debout, ça ne gêne pas !', 'ado'], ['paul', 'Ça tourne le matin, personne ne dort.']],
      jour: [['nora', 'Ça tourne en journée, personne ne dort.'], ['lili', 'Je suis à l\'école, j\'entends rien !', 'ado'], ['paul', 'Personne à la maison, personne ne râle !', 'tele']],
      soir: [['lili', 'Ça tourne pendant mes devoirs, ça va.', 'ado'], ['paul', 'Ça tourne pendant que je cuisine. Nickel.']],
    },
    voiture: {
      nuit: [['nora', 'Chargée la nuit, prête à partir !'], ['nora', 'Elle charge pendant qu\'on dort, j\'adore.']],
      matin: [['nora', 'Rechargée juste avant de partir, ouf !']],
      jour: [['nora', 'Rechargée, prête à partir !']],
      soir: [['nora', 'Branchée en rentrant, prête pour demain !']],
    },
    absente: [['nora', 'Je suis au travail avec, elle n\'est pas là !']],
    evenement: {
      'canicule-clim': ['lili', 'On a dormi au frais, comme des glaçons !', 'ado'],
      'canicule-ventilateur': ['paul', 'Le ventilo brasse de l\'air chaud. Dur, dur.'],
      'gris-film': ['nora', 'Fenêtres isolées, on est bien au chaud !'],
      'gris-rien': ['lili', 'Il fait froid, je garde mon manteau !'],
      'prix-veilles': ['paul', 'J\'éteins tout derrière vous, ça m\'occupe.'],
      'prix-laisser': ['nora', 'Le courant augmente. On fera attention.'],
      'panne-reparer': ['paul', 'L\'onduleur remarche, je l\'ai applaudi !'],
      'panne-attendre': ['nora', 'Encore en panne… On compare les devis.'],
      'batterie-remplacer': ['lili', 'Batterie neuve ! Je peux garder le carton ?', 'ado'],
      'batterie-menager': ['nora', 'On ménage la batterie. Et nous, alors ?'],
      'batterie-garder': ['paul', 'Elle tient encore. On croise les doigts.'],
      'batterie-finir': ['paul', 'Elle ne garde plus grand-chose, on fait avec.'],
    },
    humeur: {
      forme: [['nora', 'On est bien, on fait attention.'], ['tom', 'Areuh ! (Tom est de bonne humeur.)'], ['lili', 'On est en super forme !', 'ado'],
        ['paul', 'J\'ai éteint le couloir. Deux fois.'], ['nora', 'Tout le monde a bien dormi, un miracle.'], ['lili', 'J\'ai compté : une seule lampe allumée !', 'ado']],
      bien: [['paul', 'Ça va à la maison.'], ['nora', 'Ça roule, la routine.'],
        ['lili', 'Quelqu\'un a vu mon doudou ?', 'ado'], ['paul', 'Café, cartable, et on est partis.'], ['nora', 'Pas mal, cette petite organisation.']],
      fatigue: [['paul', 'On est fatigués… on allume tout.'], ['nora', 'On traîne des pieds. Un peu de calme ?']],
      bout: [['nora', 'Stop ! Il nous faut du repos.'], ['lili', 'Tout le monde est grognon. Même doudou.', 'ado']],
    },
    pilotage: [['paul', 'Tout se règle seul, on dort bien !'], ['nora', 'Plus rien à programmer, j\'adore.']],
    vert: [['lili', 'On est dans le vert ! On danse ?'], ['nora', 'Dans le vert ! On l\'a fait, tous les trois !', 'bebe']],
  },
  weber: {
    calme: {
      matin: [['josette', 'Ça tourne pendant mes mots croisés.'], ['marcel', 'La machine tourne, moi je lis le journal.']],
      jour: [['marcel', 'Sieste finie, la machine peut tourner.'], ['josette', 'Ça tourne pendant le goûter, très bien.']],
      soir: [['josette', 'Ça tourne pendant la soupe, ça ne gêne pas.'], ['marcel', 'Un peu de bruit pendant le jeu télé, ça va.']],
    },
    voiture: {
      nuit: [['marcel', 'Elle dort au garage et elle se recharge.'], ['marcel', 'Chargée la nuit, prête pour le marché !']],
      matin: [['marcel', 'Rechargée juste avant le marché, parfait.']],
      jour: [['marcel', 'Elle se recharge au garage, moi au fauteuil.'], ['marcel', 'Retour du marché, hop, je la branche.']],
      soir: [['marcel', 'Branchée avant la soupe, prête pour demain.']],
    },
    absente: [['marcel', 'Elle est au marché, et moi avec !']],
    evenement: {
      'canicule-clim': ['josette', 'On a dormi au frais, même Marcel !'],
      'canicule-ventilateur': ['marcel', 'Ventilateur ou pas, quelles nuits chaudes !'],
      'gris-film': ['filou', 'Filou ronronne : plus un courant d\'air.'],
      'gris-rien': ['josette', 'Deux gilets, et j\'ai encore froid…'],
      'prix-veilles': ['marcel', 'Tout éteindre au bouton, quelle gymnastique !'],
      'prix-laisser': ['josette', 'Tout augmente, et le courant aussi.'],
      'panne-reparer': ['marcel', 'Réparé ! J\'ai surveillé le technicien.'],
      'panne-attendre': ['josette', 'Toujours en panne, et ces devis qui traînent…'],
      'batterie-remplacer': ['marcel', 'Batterie neuve. Moi, je reste d\'origine !'],
      'batterie-menager': ['josette', 'On la ménage, comme mon dos.'],
      'batterie-garder': ['marcel', 'Elle tient encore, comme moi !'],
      'batterie-finir': ['josette', 'Elle garde peu de courant, on fait avec.'],
    },
    humeur: {
      forme: [['claire', 'Ça fait du bien d\'être à la maison.'], ['marcel', 'En pleine forme. J\'éteins derrière moi.'], ['josette', 'On a une pêche ! Marcel danse, c\'est dire.'],
        ['filou', 'Filou dort au soleil, comme les panneaux.'], ['marcel', 'Une lampe à la fois, c\'est ma règle.'], ['josette', 'Bien dormi, bien mangé, tout va bien.']],
      bien: [['josette', 'Ça va, tout doucement.'], ['marcel', 'Rien à redire. Enfin si, un peu.'],
        ['josette', 'Je note le compteur dans mon carnet.'], ['filou', 'Filou surveille la prise. On ne sait jamais.'], ['marcel', 'De mon temps, le soleil ne payait rien.']],
      fatigue: [['josette', 'On est las… on allume le petit chauffage.'], ['filou', 'Filou boude : la maison est fatiguée.']],
      bout: [['marcel', 'Ça suffit ! On a besoin de repos.'], ['josette', 'On n\'en peut plus. Même Filou se cache.']],
    },
    pilotage: [['marcel', 'Tout se règle seul, et la sieste est sauve !'], ['josette', 'Tout se règle seul, et sans la notice !']],
    vert: [['josette', 'Dans le vert ! Marcel, sors la tarte !'], ['marcel', 'Dans le vert ! Je l\'avais bien dit.']],
  },
  diallo: {
    calme: {
      matin: [['ines', 'Ça tourne pendant que je me coiffe, tranquille.'], ['moussa', 'Ça tourne pendant mon petit-déj, ça va.']],
      jour: [['awa', 'Je suis levée, la machine peut tourner.', 'jour'], ['ines', 'Ça tourne pendant mon goûter, normal.']],
      soir: [['moussa', 'Ça tourne, mais j\'ai mon casque.'], ['awa', 'Elle tourne avant ma garde, parfait.', 'jour']],
    },
    voiture: {
      nuit: [['awa', 'Rechargée, prête à partir !']],
      matin: [['awa', 'Je rentre, je la branche, je file au lit.', 'jour']],
      jour: [['awa', 'Elle sera prête pour ma nuit à l\'hôpital.', 'jour'], ['awa', 'Rechargée avant ma garde, je pars tranquille.', 'jour']],
      soir: [['awa', 'Chargée juste avant ma garde, ouf !', 'jour'], ['awa', 'Branchée en rentrant, prête pour demain.']],
    },
    absente: [['awa', 'Je suis à l\'hôpital avec, elle n\'est pas là !']],
    evenement: {
      'canicule-clim': ['awa', 'Au frais pour dormir le jour, quel bonheur !', 'jour'],
      'canicule-ventilateur': ['ines', 'Trop chaud la nuit, j\'ai dormi par terre.'],
      'gris-film': ['awa', 'Plus de courants d\'air, on est au chaud.'],
      'gris-rien': ['moussa', 'Je vis en doudoune dans le salon.'],
      'prix-veilles': ['moussa', 'Rallumer la box chaque soir, la galère…'],
      'prix-laisser': ['awa', 'Le courant augmente, j\'ai vu la facture…'],
      'panne-reparer': ['ines', 'Ça remarche, j\'ai presque tout compris !'],
      'panne-attendre': ['awa', 'Toujours en panne. Ils viennent, ces devis ?'],
      'batterie-remplacer': ['moussa', 'Batterie neuve ! Et pour mon téléphone ?'],
      'batterie-menager': ['awa', 'On la ménage. Elle a bien travaillé, elle.'],
      'batterie-garder': ['ines', 'On tire dessus, on verra bien…'],
      'batterie-finir': ['moussa', 'Elle se vide aussi vite que mon téléphone.'],
    },
    humeur: {
      forme: [['awa', 'Tout le monde dort bien, ça change tout.'], ['binta', 'Cette maison est bien tenue. Je suis fière.'], ['ines', 'On est au top, et on éteint les lumières !'],
        ['moussa', 'J\'ai éteint la console. Si, si, tout seul.'], ['awa', 'Bonne garde, bonne sieste, bonne humeur.', 'jour'], ['ines', 'J\'explique les panneaux à toute ma classe !']],
      bien: [['moussa', 'Tranquille, ça va.'], ['awa', 'Ça va, on se croise entre deux portes.'],
        ['ines', 'Moussa a encore laissé la lumière…'], ['moussa', 'C\'était Inès, pour la lumière.'], ['awa', 'Un mot sur le frigo, et ça tourne.']],
      fatigue: [['awa', 'On est crevés… et tout reste allumé.'], ['moussa', 'Trop fatigué. Ce sera écran et pizza.']],
      bout: [['awa', 'Stop. Cette famille a besoin de dormir.'], ['ines', 'On craque, là. On veut du calme !']],
    },
    pilotage: [['awa', 'Tout se règle seul, et moi, je dors.', 'jour'], ['moussa', 'Ça se règle seul, plus personne ne râle.']],
    vert: [['ines', 'On est dans le vert ! Je le dis à tous !'], ['awa', 'Dans le vert ! Je suis fière de nous.']],
  },
};

const momentDe = (h: Heure): Moment => (h < 6 || h >= 22 ? 'nuit' : h < 11.5 ? 'matin' : h < 17 ? 'jour' : 'soir');
/** Toujours la même réplique pendant un tour ; une autre à la même saison de l'année suivante. */
const auTour = <T>(l: readonly T[], tour: number): T => l[(tour + Math.floor(tour / l.length)) % l.length]!;

/* ---------- Les têtes ---------- */
const E = '#2A2A3C';
const CREME = '#FFF4DC';
interface Trait {
  peau: string;
  /** derrière le visage : cheveux, oreilles */
  dessus: string;
  buste: string;
  /** sur le visage, sous les yeux */
  frange: string;
  /** par-dessus les yeux */
  devant?: string;
  bouche?: string;
  /** couleur des cernes */
  ombre?: string;
  /** déplacement des sourcils, de la bouche et des cernes */
  sourcils?: number;
  levres?: number;
  cernes?: number;
}
const TRAITS: Record<Personne, Trait> = {
  lili: {
    peau: '#F2C49B',
    dessus: '<circle cx="13" cy="19" r="8" fill="#7A4326"/><circle cx="47" cy="19" r="8" fill="#7A4326"/><path d="M12 38C9 14 22 9 30 9s21 5 18 29z" fill="#7A4326"/>',
    buste: '<path d="M10 80c0-15 9-20 20-20s20 5 20 20z" fill="#F4B32C"/>',
    frange: '<path d="M14 32c2-11 9-15 16-15s14 4 16 15c-6-6-10-8-16-8s-10 2-16 8z" fill="#7A4326"/>',
  },
  paul: {
    peau: '#E9B48C',
    dessus: '<path d="M12 36C8 12 20 7 31 7s22 7 17 29z" fill="#3B3440"/>',
    buste: '<path d="M6 80c0-16 10-21 24-21s24 5 24 21z" fill="#9CCFD0"/><path d="M12 63c-3 5-4 11-4 17h10c0-7 1-13 4-20z" fill="#FFF4DC"/>',
    frange: '<path d="M14 42c0 14 7 20 16 20s16-6 16-20c-3 5-7 6-16 6s-13-1-16-6z" fill="#3B3440"/><path d="M14 30c1-9 7-14 17-14 8 0 14 5 15 14-7-3-9-8-10-8-5 4-14 6-22 8z" fill="#3B3440"/>',
    bouche: CREME,
  },
  nora: {
    peau: '#B87850',
    dessus: '<path d="M8 50C3 40 6 30 10 26 8 14 20 5 30 6s23 7 20 20c5 5 7 15 2 24z" fill="#2F2430"/>',
    buste: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#1E6F4C"/><path d="M24 59l6 9 6-9" fill="#FFF4DC"/>',
    frange: '<path d="M14 33c0-12 9-17 18-16 8 1 14 6 14 16-5-3-8-7-9-11-5 5-14 9-23 11z" fill="#2F2430"/>',
  },
  josette: {
    peau: '#F3CBAA',
    dessus: '<path d="M13 46A7 7 0 0 1 7.500 34 7 7 0 0 1 9.500 21 7.500 7.500 0 0 1 19.500 11 8 8 0 0 1 30 7a8 8 0 0 1 10.500 4 7.500 7.500 0 0 1 10 10 7 7 0 0 1 2 13A7 7 0 0 1 47 46z" fill="#E4DEDA"/>',
    buste: '<path d="M9 80c0-15 9-20 21-20s21 5 21 20z" fill="#F0A58A"/><path d="M24 60l6 12 6-12" fill="#FFF4DC"/><path d="M30 72v8"/>',
    frange: '<path d="M14.500 27a4 4 0 0 0 6-4.500 5 5 0 0 0 9.500-1.500 5 5 0 0 0 9.500 1.500 4 4 0 0 0 6 4.500C44.500 19 38 15 30 15s-14.500 4-15.500 12z" fill="#E4DEDA"/>',
    devant: '<g stroke="#9C3416" stroke-width="2"><circle cx="22.300" cy="39" r="6.300"/><circle cx="37.700" cy="39" r="6.300"/><path d="M28.600 38.500q1.400-1 2.800 0"/></g>',
    sourcils: -3.500, cernes: 3.700,
  },
  marcel: {
    peau: '#EFBE98',
    dessus: '<path d="M14 47C5 45 5 28 13 25h34c8 3 8 20-1 22z" fill="#CFC9C8"/>',
    buste: '<path d="M6 80c0-16 10-21 24-21s24 5 24 21z" fill="#26355C"/><path d="M21 60l9 7 9-7 3 6-7 6-5-5-5 5-7-6z" fill="#FFF4DC" stroke-width="2"/>',
    frange: '<path d="M23 25.500q7-2 14 0" stroke-width="1.600"/>',
    devant: '<path d="M30 45.500c-4-2.500-9-1-12.500 5 5 1.500 9 1 12.500-1.500 3.500 2.500 7.500 3 12.500 1.500-3.500-6-8.500-7.500-12.500-5z" fill="#CFC9C8" stroke-width="2"/>',
    levres: 1.800, cernes: -1,
  },
  awa: {
    peau: '#A56A45', ombre: '#5C3450',
    dessus: '<circle cx="30" cy="9" r="8" fill="#2F2430"/><path d="M11.500 38C9 19 19 13 30 13s21 6 18.500 25z" fill="#2F2430"/>',
    buste: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#5AA7C4"/><path d="M23 59.500l7 11 7-11" fill="#A56A45"/><path d="M37 69h8v7.500h-8z" fill="#FFF4DC" stroke-width="2"/><path d="M39.500 72.700h3" stroke="#D2502B" stroke-width="2"/>',
    frange: '<path d="M14 33c1-11 8-15.500 16-15.500S45 22 46 33c-5-6-10-8.500-16-8.500S19 27 14 33z" fill="#2F2430"/><path d="M23 19.500l-1.500 5.500M30 18.500V24M37 19.500l1.500 5.500" stroke="#6B5468" stroke-width="1.600"/>',
    devant: '<circle cx="13.500" cy="46" r="2.200" fill="#F4B32C" stroke-width="1.600"/><circle cx="46.500" cy="46" r="2.200" fill="#F4B32C" stroke-width="1.600"/>',
  },
  moussa: {
    peau: '#97603F', ombre: '#5C3450',
    dessus: '<path d="M12.500 37C9.500 17 17 9.500 30 9.500S50.500 17 47.500 37z" fill="#2F2430"/>',
    buste: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#D2502B"/><path d="M18 61q12 13 24 0l2 5q-14 13-28 0z" fill="#B8431F" stroke-width="2"/><path d="M26 73v5M34 73v5" stroke="#FFF4DC" stroke-width="2"/><path d="M14 58.500q5-2 7.500 3t-1 9.500q-5 2-7.500-3t1-9.500zM46 58.500q-5-2-7.500 3t1 9.500q5 2 7.500-3t-1-9.500z" fill="#F4B32C" stroke-width="2"/>',
    frange: '<path d="M14 32c-.5-10 5-14.500 16-14.500S46.500 22 46 32l-3.500-6q-12.500-2.500-25 0z" fill="#2F2430"/>',
  },
  ines: {
    peau: '#AD7049', ombre: '#5C3450',
    dessus: '<path d="M11 58A8 8 0 0 1 4 46 8 8 0 0 1 4 32 8.500 8.500 0 0 1 8 18 9 9 0 0 1 19 8a10 10 0 0 1 22 0 9 9 0 0 1 11 10 8.500 8.500 0 0 1 4 14 8 8 0 0 1 0 14A8 8 0 0 1 49 58z" fill="#4A2C2E"/>',
    buste: '<path d="M10 80c0-15 9-20 20-20s20 5 20 20z" fill="#F7E3B8"/><path d="M12 70h36M10.500 76h39" stroke="#1E6F4C" stroke-width="3"/><path d="M10 80c0-15 9-20 20-20s20 5 20 20"/>',
    frange: '<path d="M14 33a5 5 0 0 0 6.500-5.500 6 6 0 0 0 9.500-1 6 6 0 0 0 9.500 1A5 5 0 0 0 46 33c0-10-6-16-16-16s-16 6-16 16z" fill="#4A2C2E"/><path d="M11 22Q30 9 49 22" stroke-width="7"/><path d="M11 22Q30 9 49 22" stroke="#F4B32C" stroke-width="3"/>',
  },
  tom: {
    peau: '#E3AE86',
    dessus: '<path d="M14 34C12 16 20 13 30 13s18 3 16 21z" fill="#5A3A2E"/>',
    buste: '<path d="M11 80c0-15 9-20 19-20s19 5 19 20z" fill="#9CCFD0"/><path d="M19 61q11 10 22 0l1 7q-12 9-24 0z" fill="#FFF4DC" stroke-width="2"/>',
    frange: '<path d="M27 21q-3-9 5-9 6 1 3 6-2 2-4 0" stroke="#5A3A2E" stroke-width="3"/>',
    devant: '<path d="M17 45.500h3M40 45.500h3" stroke="#F0A58A" stroke-width="4"/>',
  },
  claire: {
    peau: '#F0C5A2',
    dessus: '<path d="M10 56C6 30 12 8 30 8s24 22 20 48l-7 2V34H17v24z" fill="#C9763A"/>',
    buste: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#26355C"/><path d="M24 59l6 8 6-8" fill="#FFF4DC"/>',
    frange: '<path d="M14 34c0-12 7-17 16-17s16 5 16 17c-4-8-9-10-13-10-6 0-13 3-19 10z" fill="#C9763A"/>',
  },
  binta: {
    peau: '#8E5A3C', ombre: '#5C3450',
    dessus: '<path d="M10 32C4 14 16 3 32 4s24 12 17 29z" fill="#D2502B"/><path d="M44 10q12-8 11 4-1 8-10 7" fill="#F4B32C"/>',
    buste: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#F4B32C"/><path d="M12 70l5 5 5-5 5 5 5-5 5 5 5-5 5 5" stroke="#D2502B" stroke-width="2.600"/>',
    frange: '<path d="M12 31q18-14 36 0-3-14-18-15T12 31z" fill="#D2502B"/><path d="M15 22q15-9 30 0" stroke="#F4B32C" stroke-width="2.600"/>',
    devant: '<path d="M17 42q-1.500 1-2 2.500M43 42q1.500 1 2 2.500" stroke-width="1.600"/><circle cx="13.500" cy="47" r="2.400" fill="#F4B32C" stroke-width="1.600"/><circle cx="46.500" cy="47" r="2.400" fill="#F4B32C" stroke-width="1.600"/>',
  },
};
/** Lili, dix ans plus tard : cheveux longs, casque autour du cou. */
const LILI_ADO: Trait = {
  peau: '#F2C49B',
  dessus: '<path d="M11 60C7 32 11 9 30 9s23 23 19 51l-6 1V34H17v27z" fill="#7A4326"/>',
  buste: '<path d="M8 80c0-15 9-20 22-20s22 5 22 20z" fill="#1E6F4C"/><path d="M17 62q13 13 26 0" stroke-width="6"/><path d="M17 62q13 13 26 0" stroke="#F0A58A" stroke-width="2.600"/>',
  frange: '<path d="M14 34c1-12 8-17 17-17s15 5 15 17c-3-6-6-9-9-11-5 6-14 10-23 11z" fill="#7A4326"/>',
};

function dessin(q: Prenom, mine: Mine, cernes: boolean, foyer: FoyerId): string {
  if (q === 'filou') return chat(mine);
  const t = q === 'lili' && aVecu(foyer, 'ado') ? LILI_ADO : TRAITS[q];
  const yeux = {
    joie: '<path d="M19 39q3.500-5 7 0M34 39q3.500-5 7 0"/>',
    bien: '<path d="M22.500 37.500v2M37.500 37.500v2" stroke-width="4"/>',
    bof: '<path d="M22.500 39v1.500M37.500 39v1.500" stroke-width="4"/>',
    mal: '<path d="M18.500 40h7M34.500 40h7" stroke-width="3"/>',
  }[mine];
  const front = {
    joie: '', bien: '',
    bof: '<path d="M18.500 34l7-1.500M41.500 34l-7-1.500" stroke-width="2"/>',
    mal: '<path d="M18 33l7.500 3M42 33l-7.500 3" stroke-width="2.400"/>',
  }[mine];
  const clair = t.bouche ?? E;
  const bouche = {
    joie: `<path d="M23.500 47.500h13q-1 7.500-6.500 7.500t-6.500-7.500z" fill="${CREME}" stroke="${E}" stroke-width="2"/>`,
    bien: `<path d="M25 49q5 4 10 0" stroke="${clair}"/>`,
    bof: `<path d="M25.500 51h9" stroke="${clair}"/>`,
    mal: `<path d="M24.500 53q5.500-6 11 0" stroke="${clair}"/>`,
  }[mine];
  const fatigue = cernes || mine === 'mal' ? '<path d="M19 43.500q3.500 2.500 7 0M34 43.500q3.500 2.500 7 0" stroke-width="1.800"/>' : '';
  return `${t.dessus}${t.buste}<path d="M24 52h12v11q-6 5-12 0z" fill="${t.peau}" stroke="none"/><path d="M14 34q0-14 16-14t16 14v6q0 18-16 18T14 40z" fill="${t.peau}"/>${t.frange}<g transform="translate(0 ${t.cernes ?? 0})" stroke="${t.ombre ?? '#7D5A7A'}">${fatigue}</g>${yeux}<g transform="translate(0 ${t.sourcils ?? 0})">${front}</g><g transform="translate(0 ${t.levres ?? 0})">${bouche}</g>${t.devant ?? ''}`;
}

/** Filou, le chat des Weber : il ronronne les yeux fermés, ou il couche les oreilles. */
function chat(mine: Mine): string {
  const roux = '#E8954C', fonce = '#B8602A';
  const oreilles = mine === 'mal'
    ? `<path d="M15 41L4 35q-1 11 9 15zM45 41l11-6q1 11-9 15z" fill="${roux}"/>`
    : `<path d="M12 44l-1-18q0-2 2-1l12 8zM48 44l1-18q0-2-2-1l-12 8z" fill="${roux}"/><path d="M15 34v-3.500l3 2zM45 34v-3.500l-3 2z" stroke="#F0A58A" stroke-width="2"/>`;
  const yeux = {
    joie: '<path d="M18.500 46q3.500-5 7 0M34.500 46q3.500-5 7 0"/>',
    bien: '<path d="M22 43.500v3M38 43.500v3" stroke-width="4"/>',
    bof: '<path d="M22 45.500v1M38 45.500v1" stroke-width="4"/><path d="M18 42.500h7.500M42 42.500h-7.500" stroke-width="2"/>',
    mal: '<path d="M18 42l7.500 4M42 42l-7.500 4" stroke-width="3"/>',
  }[mine];
  const bouche = {
    joie: '<path d="M25.500 53q2.500 3 4.500 0 2 3 4.500 0"/>',
    bien: '<path d="M26 53q2 2 4 0 2 2 4 0"/>',
    bof: '<path d="M27 54.500h6"/>',
    mal: '<path d="M26 56q4-4.500 8 0"/>',
  }[mine];
  return `<path d="M46 78c12 0 12-10 8-15" stroke-width="9"/><path d="M46 78c12 0 12-10 8-15" stroke="${roux}" stroke-width="4.500"/>
    <path d="M12 80c0-14 7-23 18-23s18 9 18 23z" fill="${roux}"/><path d="M23 80c0-9 2-14 7-14s7 5 7 14z" fill="${CREME}" stroke="none"/><path d="M12 80c0-14 7-23 18-23s18 9 18 23z"/>
    ${oreilles}<path d="M11 46q0-15 19-15t19 15q0 15-19 15T11 46z" fill="${roux}"/>
    <path d="M21 54q0-5 9-5t9 5q0 5.500-9 5.500T21 54z" fill="${CREME}" stroke="none"/>
    <path d="M30 33.500v5M24.500 34.500l1 3.500M35.500 34.500l-1 3.500" stroke="${fonce}" stroke-width="2.400"/>
    <path d="M14 51l-7-1M14.500 54.500l-6 1.500M46 51l7-1M45.500 54.500l6 1.500" stroke-width="1.500"/>
    ${yeux}<path d="M28.500 49.500h3L30 51z" fill="#D2502B" stroke="#D2502B" stroke-width="1.500"/>${bouche}`;
}

const PLUME = `fill="none" stroke="${E}" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"`;
const visage = (q: Prenom, mine: Mine, cernes: boolean, foyer: FoyerId): string =>
  `<svg viewBox="0 0 60 80" aria-hidden="true" ${PLUME}>${dessin(q, mine, cernes, foyer)}</svg>`;

/** Les plus jeunes et le chat sont plus petits. */
const TAILLE: Partial<Record<Prenom, number>> = { lili: 0.86, ines: 0.93, filou: 0.84, tom: 0.66, binta: 0.95 };
const tailleDe = (q: Prenom, foyer: FoyerId): number => (q === 'lili' && aVecu(foyer, 'ado') ? 0.95 : q === 'tom' && aVecu(foyer, 'ado') ? 0.78 : TAILLE[q] ?? 1);

/** Les trois têtes côte à côte, souriantes : un seul dessin, pour l'écran de choix. Purement décoratif. */
export function portrait(foyer: FoyerId): string {
  let x = 2;
  const tetes = tetesDe(foyer).map((q) => {
    const k = tailleDe(q, foyer);
    const g = `<g transform="translate(${x.toFixed(1)} ${(81 - 80 * k).toFixed(1)}) scale(${k})">${dessin(q, 'joie', false, foyer)}</g>`;
    x += 60 * k - 7;
    return g;
  });
  return `<svg class="fam-portrait" viewBox="0 0 ${Math.ceil(x + 9)} 80" aria-hidden="true" focusable="false" ${PLUME}>${tetes.join('')}</svg>`;
}

/* ---------- Les réactions ---------- */
const mineDe = (effet: number): Mine => (effet >= 1 ? 'joie' : effet >= -1 ? 'bien' : effet >= -5 ? 'bof' : 'mal');
const MINE_EAU: Record<Douche['eau'], Mine> = { chaude: 'joie', tiede: 'bof', froide: 'mal' };
/** Points de moral à partir desquels quelqu'un se plaint sans qu'on lui demande. */
const PLAINTE = -3;

interface Reaction { effet: number; mines: Partial<Record<Prenom, Mine>>; ligne: Ligne }

/** Seulement ceux qui sont là, et rien que la vie a rendu faux. */
const vraies = (l: readonly Ligne[], foyer: FoyerId): readonly Ligne[] => {
  const la = tetesDe(foyer);
  const v = l.filter(([q, , sauf]) => la.includes(q) && !(sauf && aVecu(foyer, sauf)));
  return v.length ? v : [[la[0]!, 'Ça me va très bien.']];
};

/** Ce que l'heure d'un appareil fait à chacun, et qui a le plus à en dire. */
function reaction(a: Appareil, etat: Etat, saison: Saison, h: Heure, joue: Douche[] | undefined): Reaction {
  const { foyer, tour } = etat;
  const dits = DIT[soucheDe(foyer)];
  const effet = confort(foyer, a, saison, h);
  const mines: Reaction['mines'] = {};
  // Après la journée (`joue`), l'heure a été acceptée : plus rien à refuser.
  const non = joue ? null : empechement(etat, a, saison, h);
  const dire = (q: Personne, v: Vecu): Reaction => ({ effet, mines, ligne: [q, auTour(vecuDe(q, foyer)[non === 'refus' ? 'refus' : v], tour)] });

  if (a === 'voiture') {
    const ligne = auTour(vraies(non ? dits.absente : dits.voiture[momentDe(h)], foyer), tour);
    mines[ligne[0]] = non ? 'bof' : mineDe(effet);
    return { effet, mines, ligne };
  }
  if (a === 'machine') {
    const reveilles = bruit(foyer, h);
    if (reveilles.length === 0) {
      const m = momentDe(h);
      for (const d of foyerDe(foyer).sommeil) mines[prenom(d.qui)] = mineDe(effet);
      return { effet, mines, ligne: auTour(vraies(dits.calme[m === 'nuit' ? 'soir' : m], foyer), tour) };
    }
    const pire = Math.max(...reveilles.map((b) => b.gene));
    for (const b of reveilles) mines[prenom(b.qui)] = mineDe((effet * b.gene) / pire);
    const q = prenom(auTour(reveilles.filter((b) => b.gene === pire), tour).qui);
    if (!non && mines[q] !== 'mal' && reveilles.every((b) => b.fin)) return { effet, mines, ligne: [q, auTour(UN_PEU_TOT, tour)] };
    return dire(q, mines[q] === 'mal' ? 'reveil' : 'gene');
  }
  const douches = joue ?? douchesDuJour(foyer, saison, h);
  const rang = (d: Douche): number => MINES.indexOf(MINE_EAU[d.eau]);
  for (const d of douches) {
    const q = prenom(d.qui);
    if (MINES.indexOf(mines[q] ?? 'joie') >= rang(d)) mines[q] = MINE_EAU[d.eau];
  }
  const pire = Math.min(...douches.map(rang));
  const touche = auTour(douches.filter((d) => rang(d) === pire), tour);
  return dire(prenom(touche.qui), touche.eau);
}

export interface VueFamille {
  etat: Etat;
  heures: Record<Appareil, Heure>;
  /** appareils que le joueur règle à ce tour ; vide avec le pilotage */
  appareils: Appareil[];
  evenement: string | null;
  saison: Saison;
  /** appareil touché à l'instant : la personne concernée répond */
  touche?: Appareil | null;
  /** après la journée : moral obtenu. Sinon il est prévu à partir des choix. */
  obtenu?: number;
  /** le compte vient de passer dans le vert */
  vert?: boolean;
  /** après la journée : les heures réelles, utiles quand le pilotage a choisi */
  bilan?: Bilan;
}

export interface Famille { montrer(v: VueFamille): string }

export function creerFamille(hote: HTMLElement): Famille {
  hote.innerHTML = `
    <div class="fam-gens" aria-hidden="true"></div>
    <div class="fam-bulle">
      <p class="fam-moral"><span>Moral</span><span class="fam-jauge" aria-hidden="true"><i></i></span><b></b></p>
      <p class="fam-dit"><span></span></p>
    </div>`;
  const gens = hote.querySelector<HTMLElement>('.fam-gens')!;
  const barre = hote.querySelector<HTMLElement>('.fam-jauge i')!;
  const mot = hote.querySelector<HTMLElement>('.fam-moral b')!;
  const dit = hote.querySelector<HTMLElement>('.fam-dit span')!;
  let famille: FoyerId | null = null;
  let tetes: { q: Prenom; el: HTMLElement; cle: string; saut: number }[] = [];
  let ecrit = '';

  function asseoir(foyer: FoyerId): void {
    famille = foyer;
    gens.replaceChildren();
    const la = tetesDe(foyer);
    gens.classList.toggle('fam-serres', la.length > 3);
    tetes = la.map((q) => {
      const el = document.createElement('span');
      el.className = 'fam-tete';
      el.dataset.qui = q;
      el.style.setProperty('--taille', String(tailleDe(q, foyer) * (la.length > 3 ? 0.84 : 1)));
      gens.append(el);
      return { q, el, cle: '', saut: 0 };
    });
  }

  function peindre(t: (typeof tetes)[number], mine: Mine, cernes: boolean): void {
    const cle = `${mine}${cernes}`;
    if (t.cle === cle) return;
    const premier = !t.cle;
    t.cle = cle;
    t.el.innerHTML = visage(t.q, mine, cernes, famille!);
    // Un sursaut de temps en temps, jamais un tremblement pendant qu'on fait glisser une heure.
    const la = performance.now();
    if (!premier && la - t.saut > 900) { t.el.classList.remove('fam-change'); void t.el.offsetWidth; t.el.classList.add('fam-change'); }
    if (!premier) t.saut = la;
  }

  return {
    montrer(v) {
      const { moral, voiture, pilotage, foyer, tour } = v.etat;
      if (foyer !== famille) asseoir(foyer);
      const paroles = DIT[soucheDe(foyer)];
      const apresCoup = v.obtenu ?? v.bilan?.moralApres;
      const joue = apresCoup !== undefined;
      const vert = v.vert ?? v.bilan?.passageAuVert ?? false;
      const heures = v.bilan?.heures ?? v.heures;
      const pilote = pilotage || v.bilan?.choix.achats.includes('pilotage');
      const evenement = v.evenement ?? '';
      const effetEvenement = CONFORT_EVENEMENT[evenement] ?? 0;
      // Le pilotage choisira ses heures avec la vraie météo : avant la journée, on ne promet rien.
      const apres = apresCoup ?? (pilote ? Math.min(100, Math.max(0, moral + effetEvenement))
        : moralSuivant(moral, confortAppareils(foyer, heures, v.saison, voiture) + effetEvenement));
      const h = humeur(apres);
      const avant = humeur(moral);
      const las = (x: Humeur): boolean => x === 'fatigue' || x === 'bout';

      const regles: Appareil[] = v.bilan && pilote ? ['machine', 'ballon', 'voiture'] : v.appareils;
      const reactions = regles.filter((a) => a !== 'voiture' || voiture)
        .map((a) => ({ a, ...reaction(a, v.etat, v.saison, heures[a], joue ? v.bilan?.douches ?? douchesDuJour(foyer, v.saison, heures.ballon) : undefined) }));
      const touchee = v.touche ? reactions.find((r) => r.a === v.touche) : undefined;
      const pire = [...reactions].sort((x, y) => x.effet - y.effet)[0];
      const plainte = pire && pire.effet <= PLAINTE ? pire : undefined;
      const dite = joue ? paroles.evenement[evenement] : undefined;
      const nouvelle = dite && tetesDe(foyer).includes(dite[0]) && !(dite[2] && aVecu(foyer, dite[2])) ? dite : undefined;

      const ligne: Ligne = vert ? auTour(vraies(paroles.vert, foyer), tour)
        : touchee ? touchee.ligne
        : !joue && las(avant) ? auTour(vraies(paroles.humeur[avant], foyer), tour)
        : nouvelle && (!plainte || plainte.effet > effetEvenement) ? nouvelle
        : plainte ? plainte.ligne
        : pilote && !las(h) && (tour % 4 === 0 || (joue && v.bilan?.choix.achats.includes('pilotage'))) ? auTour(vraies(paroles.pilotage, foyer), tour >> 2)
        // Le matin, avec le pilotage, ou un soir sur deux : la vie de la maison plutôt que les appareils.
        : joue && !las(h) && tour % 2 === 1 ? auTour(vraies(paroles.humeur[h], foyer), tour + 2)
        : joue && !las(h) && reactions.length ? auTour(reactions, tour).ligne
        : auTour(vraies(paroles.humeur[joue ? h : avant], foyer), tour);
      const [qui, texte] = ligne;
      const nom = qui === 'filou' ? null : NOMS[qui];

      const fond: Mine = h === 'forme' ? 'joie' : h === 'bien' ? 'bien' : h === 'fatigue' ? 'bof' : 'mal';
      const plafond = vert ? 3 : h === 'fatigue' ? 2 : h === 'bout' ? 1 : 3;
      // Filou sent tout : il a la tête du plus mal loti.
      const rangs = tetes.map(({ q }) => {
        const siennes = reactions.flatMap((r) => (q === 'filou' ? Object.values(r.mines) : r.mines[q] ?? []));
        return vert ? 3 : Math.min(plafond, ...(siennes.length ? siennes : [fond]).map((m) => MINES.indexOf(m)));
      });
      tetes.forEach((t, i) => {
        peindre(t, MINES[rangs[i]!]!, las(h));
        t.el.classList.toggle('fam-parle', qui === t.q);
      });

      const ecart = apres - moral;
      const sens = ecart >= 1 ? ' ▲' : ecart <= -1 ? ' ▼' : '';
      barre.style.transform = `scaleX(${(apres / 100).toFixed(3)})`;
      if (hote.dataset.humeur !== h) hote.dataset.humeur = h;
      const etiquette = `${MOTS[h]}${sens}`;
      if (mot.textContent !== etiquette) mot.textContent = etiquette;
      const html = `${nom ? `<b>${nom}</b> ` : ''}${txt(texte)}`;
      if (html !== ecrit) dit.innerHTML = ecrit = html;
      return `Moral de la famille : ${MOTS[h]}${ecart >= 1 ? ', en hausse' : ecart <= -1 ? ', en baisse' : ''}. ${nom ? `${nom} : ` : ''}${texte}`;
    },
  };
}
