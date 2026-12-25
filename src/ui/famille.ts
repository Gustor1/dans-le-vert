// La famille, assise au bord du toit : trois visages qui réagissent en direct aux choix.
// Lili dort au-dessus de la machine, Paul se douche tôt, Nora part travailler en voiture.
import './famille.css';
import type { Appareil, Creneau, Etat, Saison } from '../moteur/types';
import { CONFORT_EVENEMENT, confort, confortAppareils, humeur, moralSuivant, type Humeur } from '../moteur';
import { txt } from './format';

type Prenom = 'lili' | 'paul' | 'nora';
type Mine = 'joie' | 'bien' | 'bof' | 'mal';
const MINES: readonly Mine[] = ['mal', 'bof', 'bien', 'joie'];
const QUI: Record<Appareil, Prenom> = { machine: 'lili', ballon: 'paul', voiture: 'nora' };
const NOMS: Record<Prenom, string> = { lili: 'Lili', paul: 'Paul', nora: 'Nora' };
export const MOTS: Record<Humeur, string> = { forme: 'en forme', bien: 'ça va', fatigue: 'fatiguée', bout: 'à bout' };

const DIT: Record<Appareil, Record<Saison, Record<Creneau, string>>> = {
  machine: {
    ete: { matin: 'Ça tourne pendant mon petit-déj.', midi: 'On n\'entend rien, on est dehors !', soir: 'Le bruit me réveille. Je dors mal…' },
    hiver: { matin: 'Ça tourne pendant mon petit-déj.', midi: 'Je suis à l\'école, ça ne gêne pas !', soir: 'Le bruit me réveille. Je dors mal…' },
  },
  ballon: {
    ete: { matin: 'Ma douche du matin est tiède.', midi: 'L\'eau reste chaude, ça me va.', soir: 'Douche bien chaude au réveil !' },
    hiver: { matin: 'Douche froide au réveil, brrr !', midi: 'Au réveil, l\'eau est un peu tiède.', soir: 'Douche bien chaude au réveil !' },
  },
  voiture: {
    ete: { matin: 'Je pars travailler, elle est vide !', midi: 'À midi, je dois la laisser ici.', soir: 'Chargée la nuit, prête à partir !' },
    hiver: { matin: 'Je pars travailler, elle est vide !', midi: 'À midi, je dois la laisser ici.', soir: 'Chargée la nuit, prête à partir !' },
  },
};
const DIT_EVENEMENT: Record<string, string> = {
  'canicule-clim': 'On a dormi au frais !', 'canicule-ventilateur': 'Il a fait bien chaud la nuit…',
  'gris-film': 'On est bien au chaud ici.', 'gris-rien': 'Il a fait froid et sombre…',
};
const ETATS: Record<Humeur, string> = {
  forme: 'On est bien, on fait attention.', bien: 'Ça va à la maison.',
  fatigue: 'On est fatigués… on allume tout.', bout: 'Stop ! Il nous faut du repos.',
};

const E = '#2A2A3C';
function visage(q: Prenom, mine: Mine, cernes: boolean): string {
  const peau = { lili: '#F2C49B', paul: '#E9B48C', nora: '#B87850' }[q];
  const dessus = {
    lili: `<circle cx="13" cy="19" r="8" fill="#7A4326"/><circle cx="47" cy="19" r="8" fill="#7A4326"/><path d="M12 38C9 14 22 9 30 9s21 5 18 29z" fill="#7A4326"/>`,
    paul: '<path d="M12 36C8 12 20 7 31 7s22 7 17 29z" fill="#3B3440"/>',
    nora: '<path d="M8 50C3 40 6 30 10 26 8 14 20 5 30 6s23 7 20 20c5 5 7 15 2 24z" fill="#2F2430"/>',
  }[q];
  const buste = {
    lili: '<path d="M10 80c0-15 9-20 20-20s20 5 20 20z" fill="#F4B32C"/>',
    paul: '<path d="M6 80c0-16 10-21 24-21s24 5 24 21z" fill="#9CCFD0"/><path d="M12 63c-3 5-4 11-4 17h10c0-7 1-13 4-20z" fill="#FFF4DC"/>',
    nora: '<path d="M7 80c0-16 10-21 23-21s23 5 23 21z" fill="#1E6F4C"/><path d="M24 59l6 9 6-9" fill="#FFF4DC"/>',
  }[q];
  const frange = {
    lili: '<path d="M14 32c2-11 9-15 16-15s14 4 16 15c-6-6-10-8-16-8s-10 2-16 8z" fill="#7A4326"/>',
    paul: '<path d="M14 30c1-9 7-14 17-14 8 0 14 5 15 14-7-3-9-8-10-8-5 4-14 6-22 8z" fill="#3B3440"/>',
    nora: '<path d="M14 33c0-12 9-17 18-16 8 1 14 6 14 16-5-3-8-7-9-11-5 5-14 9-23 11z" fill="#2F2430"/>',
  }[q];
  const barbe = q === 'paul' ? '<path d="M14 42c0 14 7 20 16 20s16-6 16-20c-3 5-7 6-16 6s-13-1-16-6z" fill="#3B3440"/>' : '';
  const yeux = {
    joie: '<path d="M19 39q3.500-5 7 0M34 39q3.500-5 7 0"/>',
    bien: `<path d="M22.500 37.500v2M37.500 37.500v2" stroke-width="4"/>`,
    bof: `<path d="M22.500 39v1.500M37.500 39v1.500" stroke-width="4"/><path d="M18.500 34l7-1.500M41.500 34l-7-1.500" stroke-width="2"/>`,
    mal: '<path d="M18.500 40h7M34.500 40h7" stroke-width="3"/><path d="M18 33l7.500 3M42 33l-7.500 3" stroke-width="2.400"/>',
  }[mine];
  const clair = q === 'paul' ? '#FFF4DC' : E;
  const bouche = {
    joie: `<path d="M23.500 47.500h13q-1 7.500-6.500 7.500t-6.500-7.500z" fill="#FFF4DC" stroke="${E}" stroke-width="2"/>`,
    bien: `<path d="M25 49q5 4 10 0" stroke="${clair}"/>`,
    bof: `<path d="M25.500 51h9" stroke="${clair}"/>`,
    mal: `<path d="M24.500 53q5.500-6 11 0" stroke="${clair}"/>`,
  }[mine];
  const fatigue = cernes || mine === 'mal' ? '<path d="M19 43.500q3.500 2.500 7 0M34 43.500q3.500 2.500 7 0" stroke="#7D5A7A" stroke-width="1.800"/>' : '';
  const goutte = q === 'paul' && mine === 'mal' ? '<path d="M50 22q-5 6-5 9a5 5 0 0 0 10 0q0-3-5-9z" fill="#5AA7C4" stroke-width="2"/>' : '';
  return `<svg viewBox="0 0 60 80" aria-hidden="true" fill="none" stroke="${E}" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round">${dessus}${buste}
    <path d="M24 52h12v11q-6 5-12 0z" fill="${peau}" stroke="none"/><path d="M14 34q0-14 16-14t16 14v6q0 18-16 18T14 40z" fill="${peau}"/>${barbe}${frange}${fatigue}${yeux}${bouche}${goutte}</svg>`;
}

const mineDe = (effet: number): Mine => (effet >= 1 ? 'joie' : effet >= -1 ? 'bien' : effet >= -5 ? 'bof' : 'mal');

export interface VueFamille {
  etat: Etat;
  heures: Record<Appareil, Creneau>;
  /** appareils que le joueur règle à ce tour ; vide avec le pilotage */
  appareils: Appareil[];
  evenement: string | null;
  saison: Saison;
  /** appareil touché à l'instant : c'est cette personne qui parle */
  touche?: Appareil | null;
  /** après la journée : moral obtenu. Sinon il est prévu à partir des choix. */
  obtenu?: number;
  /** le compte vient de passer dans le vert */
  vert?: boolean;
}

export interface Famille { montrer(v: VueFamille): string }

export function creerFamille(hote: HTMLElement): Famille {
  hote.innerHTML = `
    <div class="fam-gens" aria-hidden="true">${(Object.keys(NOMS) as Prenom[]).map((q) => `<span class="fam-tete" data-qui="${q}"></span>`).join('')}</div>
    <div class="fam-bulle">
      <p class="fam-moral"><span>Moral</span><span class="fam-jauge" aria-hidden="true"><i></i></span><b></b></p>
      <p class="fam-dit"></p>
    </div>`;
  const barre = hote.querySelector<HTMLElement>('.fam-jauge i')!;
  const mot = hote.querySelector<HTMLElement>('.fam-moral b')!;
  const dit = hote.querySelector<HTMLElement>('.fam-dit')!;
  const tetes = [...hote.querySelectorAll<HTMLElement>('.fam-tete')];

  return {
    montrer(v) {
      const { moral, voiture, pilotage } = v.etat;
      const effet = (pilotage ? 0 : confortAppareils(v.heures, v.saison, voiture)) + (CONFORT_EVENEMENT[v.evenement ?? ''] ?? 0);
      const apres = v.obtenu ?? (pilotage ? moral : moralSuivant(moral, effet));
      const h = humeur(apres);
      const effets = v.appareils.map((a) => ({ a, e: confort(a, v.saison, v.heures[a]) }));
      const fond: Mine = h === 'forme' ? 'joie' : h === 'bien' ? 'bien' : h === 'fatigue' ? 'bof' : 'mal';

      // Qui parle : la personne touchée, sinon la plus gênée, sinon tout le monde.
      const pire = [...effets].sort((x, y) => x.e - y.e)[0];
      const avant = humeur(moral);
      const parle = v.touche ?? (v.obtenu === undefined && (avant === 'fatigue' || avant === 'bout') ? null : pire && pire.e <= -3 ? pire.a : v.obtenu !== undefined && pire ? effets.at(-1)!.a : null);
      const surEvenement = v.vert ? 'On est dans le vert, bravo !' : v.touche ? undefined : v.obtenu === undefined ? undefined : DIT_EVENEMENT[v.evenement ?? ''];
      const texte = surEvenement ?? (parle ? DIT[parle][v.saison][v.heures[parle]] : pilotage && h !== 'fatigue' && h !== 'bout' ? 'Tout se règle seul, on dort bien !' : ETATS[v.obtenu === undefined ? avant : h]);
      const nom = !surEvenement && parle ? NOMS[QUI[parle]] : null;

      for (const t of tetes) {
        const q = t.dataset.qui as Prenom;
        const sien = effets.find((x) => QUI[x.a] === q);
        let m = MINES.indexOf(sien ? mineDe(sien.e) : fond);
        if (v.vert) m = 3;
        if (h === 'fatigue') m = Math.min(m, 2);
        if (h === 'bout') m = Math.min(m, 1);
        const mine = MINES[m]!;
        const cle = `${mine}${h === 'fatigue' || h === 'bout'}`;
        if (t.dataset.mine !== cle) {
          const premier = !t.dataset.mine;
          t.dataset.mine = cle;
          t.innerHTML = visage(q, mine, h === 'fatigue' || h === 'bout');
          if (!premier) { t.classList.remove('fam-change'); void t.offsetWidth; t.classList.add('fam-change'); }
        }
        t.classList.toggle('fam-parle', nom === NOMS[q]);
      }
      const ecart = apres - moral;
      const sens = ecart >= 1 ? ' ▲' : ecart <= -1 ? ' ▼' : '';
      barre.style.transform = `scaleX(${(apres / 100).toFixed(3)})`;
      hote.dataset.humeur = h;
      mot.textContent = `${MOTS[h]}${sens}`;
      dit.innerHTML = `${nom ? `<b>${nom}</b> ` : ''}${txt(texte)}`;
      return `Moral de la famille : ${MOTS[h]}${ecart >= 1 ? ', en hausse' : ecart <= -1 ? ', en baisse' : ''}. ${nom ? `${nom} : ` : ''}${texte}`;
    },
  };
}
