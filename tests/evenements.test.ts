import { describe, expect, it } from 'vitest';
import { DONNEES } from '../src/donnees';
import { EFFET_NEUTRE, ageFragile, effetEvenement, suiteEvenement } from '../src/evenements';
import { LIMITE_DETTE, LISTE_FOYERS, aVecu, achatRefuse, choixParDefaut, jouer, nouvellePartie } from '../src/moteur';
import { JOURS } from '../src/moteur/hypotheses';
import type { Achat, Bilan, Choix, Etat, Evenement } from '../src/moteur/types';

const IDS = LISTE_FOYERS.map((f) => f.id);

function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function etatFactice(p: Partial<Etat> = {}): Etat {
  return {
    graine: 1, foyer: 'martin', temoin: 'martin', onduleurPose: 0, visite: null, tour: 0, compte: -1500, puissance: 0.5, panneaux: 1, batterie: 1, batterieNeuve: 1, pilotage: false,
    voiture: false, moral: 60, prixPlein: 0.2142, prixCreux: 0.1589, prixVente: 0.011, prevision: { meteo: 'soleil', confiance: 0.7 },
    evenement: null, anneeVert: null, historique: [], interne: {}, ...p,
  };
}
const bilan = (tour: number, evenement: string | null) =>
  ({ tour, choix: { appareils: { machine: 13, ballon: 13, voiture: 2 }, batterie: 'garder', achats: [], evenement } }) as unknown as Bilan;

type Politique = (e: Evenement, alea: () => number) => string;
const auHasard: Politique = (e, alea) => { const l = e.options.filter((o) => !o.refus); return l[Math.floor(alea() * l.length)]!.id; };
interface Tire { tour: number; e: Evenement; choisi: string; avant: Etat }

/** Une vraie partie : réponses et achats au hasard, horaires de départ. */
function partie(graine: number, politique: Politique = auHasard): { tires: Tire[]; fin: Etat } {
  const joueur = hasard(graine + 1e6);
  let etat = nouvellePartie(graine, IDS[graine % 3]!);
  const tires: Tire[] = [];
  while (etat.tour < 40) {
    const choisi = etat.evenement ? politique(etat.evenement, joueur) : null;
    if (etat.evenement) tires.push({ tour: etat.tour, e: etat.evenement, choisi: choisi!, avant: etat });
    const c: Choix = { ...choixParDefaut(etat), evenement: choisi };
    const tirage = joueur();
    const envie: Achat | null = tirage < 0.05 ? 'batterie' : tirage < 0.12 ? 'panneau' : tirage < 0.15 ? 'visite' : null;
    const choix = envie && !achatRefuse(etat, { ...c, achats: [envie] }) ? { ...c, achats: [envie] } : c;
    etat = jouer(etat, choix, { phrase: false }).etat;
  }
  return { tires, fin: etat };
}
const parties = Array.from({ length: 150 }, (_, g) => partie(g + 1));
const tous = parties.flatMap((p) => p.tires);

describe('tirage sur 150 parties', () => {
  it('donne entre 9 et 22 événements, jamais dans les 3 premiers tours', () => {
    for (const { tires } of parties) {
      expect(tires.length).toBeGreaterThanOrEqual(9);
      expect(tires.length).toBeLessThanOrEqual(22);
      expect(tires[0]!.tour).toBeGreaterThanOrEqual(3);
    }
  });

  it('raconte toute la vie de chaque famille, chaque chose une seule fois', () => {
    for (const { tires, fin } of parties) {
      const vie = tires.filter((x) => x.e.type === 'vie').map((x) => x.e.cle);
      expect(new Set(vie).size).toBe(vie.length);
      expect(vie.length, fin.foyer).toBe(6);
    }
  });

  it('change d\'histoires et d\'ordre d\'une partie à l\'autre', () => {
    for (const f of IDS) {
      const recits = parties.filter((p) => p.fin.foyer.startsWith(f)).map((p) => p.tires.filter((x) => x.e.type === 'vie').map((x) => x.e.cle).join());
      expect(new Set(recits).size, f).toBeGreaterThanOrEqual(f === 'diallo' ? 5 : 8);
    }
    for (const x of tous.filter((t) => t.e.cle === 'velo')) expect(x.avant.voiture).toBe(true);
    for (const cle of ['frigo', 'clim', 'velo']) expect(tous.filter((t) => t.e.cle === cle).length, cle).toBeGreaterThan(30);
  });

  it('ne laisse jamais une panne disparaître sans réparation', () => {
    for (const { tires } of parties) tires.forEach((a, i) => {
      if (a.choisi !== 'panne-attendre' || a.tour === 39) return;
      expect(tires[i + 1]!.tour).toBe(a.tour + 1);
      expect(tires[i + 1]!.e.type).toBe('panne');
      expect(tires[i + 1]!.choisi).toBe('panne-reparer');
    });
  });

  it('respecte les saisons, et l\'onduleur ne lâche qu\'à son âge', () => {
    for (const { tour, e, avant } of tous) {
      if (e.type === 'canicule' || e.type === 'grele' || e.type === 'salissure') expect(tour % 2, e.type).toBe(0);
      if (e.type === 'hiver-gris') expect(tour % 2).toBe(1);
      if (e.type === 'panne') expect(tour - avant.onduleurPose).toBeGreaterThanOrEqual(20);
    }
  });

  it('une visite d\'entretien repousse la panne de l\'onduleur', () => {
    const e = nouvellePartie(1);
    expect(ageFragile(jouer(e, { ...choixParDefaut(e), achats: ['visite'] }).etat)).toBe(ageFragile(e) + 4);
  });

  it('montre tous les types et limite ce qui doit rester rare', () => {
    expect([...new Set(tous.map((x) => x.e.type))].sort()).toEqual(['batterie-vieillit', 'canicule', 'chauffe-eau', 'demarcheur', 'grele', 'hausse-prix', 'hiver-gris', 'ombre', 'panne', 'promo', 'salissure', 'vie']);
    for (const { tires } of parties) {
      const n = (type: string) => tires.filter((x) => x.e.type === type).length;
      expect(n('hausse-prix')).toBeLessThanOrEqual(2);
      expect(n('salissure')).toBeLessThanOrEqual(2);
      expect(n('demarcheur')).toBeLessThanOrEqual(1);
      expect(n('grele')).toBeLessThanOrEqual(1);
      expect(n('promo')).toBeLessThanOrEqual(1);
      expect(n('ombre')).toBeLessThanOrEqual(1);
    }
  });

  it('est reproductible avec la même graine', () => expect(partie(7)).toEqual(partie(7)));

  it('garde des textes courts, tutoyés, sans tiret long ni émoji', () => {
    for (const { e, avant } of tous) {
      expect(e.titre.length, e.titre).toBeLessThanOrEqual(30);
      expect(e.texte.length, e.texte).toBeLessThanOrEqual(170);
      expect(e.options.length, e.cle).toBeGreaterThanOrEqual(e.type === 'vie' || e.titre === 'Les devis sont là' ? 1 : 2); // un départ, un devis reçu : rien à choisir, juste à savoir
      expect(e.options.length).toBeLessThanOrEqual(3);
      const suites = e.options.map((o) => suiteEvenement(avant, o.id) ?? '');
      for (const o of e.options) {
        expect(o.titre.length, o.titre).toBeLessThanOrEqual(30);
        expect(o.detail.length, o.detail).toBeLessThanOrEqual(80);
        expect(Number.isFinite(o.cout) && o.cout >= 0).toBe(true);
      }
      for (const x of suites) { expect(x.length, x).toBeLessThanOrEqual(110); expect(x).not.toMatch(/\.$/); }
      const tout = [e.titre, e.texte.replace(/«[^»]*»/, ''), ...suites, ...e.options.flatMap((o) => [o.titre, o.detail])].join(' ');
      expect(tout, tout).not.toMatch(/[—–]|\p{Extended_Pictographic}|\bvo(us|tre|s)\b/iu);
      expect(tout).not.toMatch(/undefined|NaN/);
    }
  });

  it('chaque réponse se joue, et coûte ce qui est affiché', () => {
    const vus = new Set<string>();
    for (const { e, avant } of tous) for (const o of e.options.filter((x) => !x.refus)) {
      if (vus.has(o.id)) continue;
      vus.add(o.id);
      const { bilan } = jouer(avant, { ...choixParDefaut(avant), evenement: o.id });
      expect(bilan.depense, o.id).toBeCloseTo(o.cout, 6);
      expect(bilan.histoire).toEqual({ cle: e.cle, titre: e.titre, reponse: o.titre });
    }
    expect(vus.size).toBeGreaterThan(40);
  });
});

describe('effets', () => {
  it('sont neutres pour une option inconnue, et le coût est celui affiché', () => {
    expect(effetEvenement(etatFactice(), 'rien')).toEqual(EFFET_NEUTRE);
    for (const { e } of tous) for (const o of e.options) {
      expect(effetEvenement(etatFactice({ evenement: e, puissance: 9 }), o.id).cout).toBe(o.cout);
    }
  });

  it("calcule l'onduleur et la batterie avec DONNEES", () => {
    const etat = etatFactice({ puissance: 3, batterieNeuve: 5 });
    expect(effetEvenement(etat, 'panne-reparer').cout).toBe(DONNEES.coutOnduleur.valeur * 3);
    const b = effetEvenement(etat, 'batterie-remplacer');
    expect(b.cout).toBe(DONNEES.coutBatterie.valeur * 5);
    expect(b.batterieRemplacee).toBe(true);
    const apres = etatFactice({ puissance: 3, tour: 21, historique: [bilan(20, 'panne-attendre')] });
    expect(effetEvenement(apres, 'panne-reparer').cout).toBeLessThan(DONNEES.coutOnduleur.valeur * 3);
  });
});

// Petit calcul à la main, avec des ordres de grandeur du jeu : le bon choix dépend de la situation.
describe('dilemmes', () => {
  /** Coût d'une option en € : dépense + courant du soir acheté sur la saison. */
  const coutSoir = (id: string, soirKwh: number, solaireSoirKwh: number, prix: number) => {
    const jours = JOURS[id.startsWith('gris') ? 'hiver' : 'ete'];
    const e = effetEvenement(etatFactice(), id);
    return e.cout + Math.max(0, soirKwh * e.facteurConsoSoir - solaireSoirKwh) * jours * prix;
  };
  it('canicule : la clim gagne avec une grosse batterie, le ventilateur sans', () => {
    expect(coutSoir('canicule-clim', 2.2, 5, 0.23)).toBeLessThan(coutSoir('canicule-ventilateur', 2.2, 5, 0.23));
    expect(coutSoir('canicule-clim', 2.2, 0.5, 0.23)).toBeGreaterThan(coutSoir('canicule-ventilateur', 2.2, 0.5, 0.23));
  });
  it('film et veilles : rentables quand le courant est cher, pas toujours au début', () => {
    expect(coutSoir('gris-rien', 3.6, 0, 0.22)).toBeLessThan(coutSoir('gris-film', 3.6, 0, 0.22));
    expect(coutSoir('gris-rien', 3.6, 0, 0.33)).toBeGreaterThan(coutSoir('gris-film', 3.6, 0, 0.33));
    expect(coutSoir('prix-laisser', 3.6, 4, 0.24)).toBeLessThan(coutSoir('prix-veilles', 3.6, 4, 0.24));
    expect(coutSoir('prix-laisser', 3.6, 0.3, 0.3)).toBeGreaterThan(coutSoir('prix-veilles', 3.6, 0.3, 0.3));
  });
  it('panne : attendre un été peut payer avec un très grand toit, pas avec un petit', () => {
    const perte = (kwc: number) => {
      const prod = 737 * kwc; // kWh d'un été
      const utile = (p: number) => Math.min(p * 0.8, 2600);
      return (utile(prod) - utile(prod * 0.3)) * 0.27;
    };
    const remise = (kwc: number) => {
      const avant = effetEvenement(etatFactice({ puissance: kwc }), 'panne-reparer').cout;
      return avant - effetEvenement(etatFactice({ puissance: kwc, historique: [bilan(21, 'panne-attendre')] }), 'panne-reparer').cout;
    };
    expect(perte(1.5)).toBeGreaterThan(remise(1.5));
    expect(perte(9)).toBeLessThan(remise(9));
  });
  /** Compte final selon la réponse, tout le reste étant pareil. */
  const finir = (depart: Etat, reponse: string): number => {
    let e = jouer(depart, { ...choixParDefaut(depart), evenement: reponse }, { phrase: false }).etat;
    while (e.tour < 40) e = jouer(e, choixParDefaut(e), { phrase: false }).etat;
    return e.compte;
  };
  it('batterie en promo et arbre : la bonne réponse dépend du toit', () => {
    const ecarts = { promo: [[], []] as number[][], arbre: [[], []] as number[][] };
    for (let g = 1; g <= 60; g++) for (const grand of [0, 1]) {
      let e = nouvellePartie(g, 'martin');
      while (e.tour < 40) {
        if (e.evenement?.cle === 'promo') ecarts.promo[grand]!.push(finir(e, 'promo-oui') - finir(e, 'promo-non'));
        if (e.evenement?.cle === 'arbre') ecarts.arbre[grand]!.push(finir(e, 'arbre-tailler') - finir(e, 'arbre-laisser'));
        const c = choixParDefaut(e);
        const achats: Achat[] = e.tour === 3 ? (grand ? ['panneau', 'panneau'] : ['kit']) : [];
        e = jouer(e, { ...c, achats }, { phrase: false }).etat;
      }
    }
    const m = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    expect(m(ecarts.promo[0]!)).toBeLessThan(0);
    expect(m(ecarts.promo[1]!)).toBeGreaterThan(0);
    // Un petit toit utilise tout son soleil : l'ombre lui coûte cher. Un grand perd surtout du surplus, vendu presque rien.
    expect(m(ecarts.arbre[0]!)).toBeGreaterThan(0);
    expect(m(ecarts.arbre[1]!)).toBeLessThan(0);
  });
  it('la banque refuse ce qui dépasse la limite, sauf les réparations et les petites dépenses', () => {
    let refuses = 0;
    for (let g = 1; g <= 60; g++) {
      let e = nouvellePartie(g, IDS[g % 3]!);
      while (e.tour < 40) {
        const options = e.evenement?.options ?? [];
        if (e.evenement) expect(options.some((o) => !o.refus), e.evenement.cle).toBe(true);
        for (const o of options) {
          const trop = o.cout > 200 && e.compte - o.cout < LIMITE_DETTE && !['panne-reparer', 'grele-assurance'].includes(o.id);
          expect(!!o.refus, o.id).toBe(trop);
          if (o.refus) { refuses++; expect(() => jouer(e, { ...choixParDefaut(e), evenement: o.id })).toThrow(/impossible/); }
        }
        const c = choixParDefaut(e);
        const achats: Achat[] = !achatRefuse(e, { ...c, achats: ['batterie'] }) ? ['batterie'] : [];
        e = jouer(e, { ...c, achats }, { phrase: false }).etat;
      }
    }
    expect(refuses).toBeGreaterThan(10);
  });

  it('un chauffe-eau économe lâche après 15 ans, et on peut revenir à un classique', () => {
    let e = nouvellePartie(4, 'martin');
    let lache = -1;
    while (e.tour < 40) {
      if (e.evenement?.cle === 'thermo-use') { expect(lache).toBe(-1); lache = e.tour; expect(aVecu(e.foyer, 'thermo')).toBe(true); }
      const evenement = e.evenement?.cle === 'thermo-use' ? 'thermo-classique' : choixParDefaut(e).evenement;
      e = jouer(e, { ...choixParDefaut(e), evenement, achats: e.tour === 3 ? ['thermo'] : [] }, { phrase: false }).etat;
    }
    expect(lache).toBeGreaterThanOrEqual(33);
    expect(lache).toBeLessThanOrEqual(36);
    expect(aVecu(e.foyer, 'thermo')).toBe(false);
  });

  it('batterie : ménager gagne tôt, continuer à fond gagne tard', () => {
    // capacité cumulée jusqu'au tour 40, elle lâche environ 6 tours plus tard
    const menager = (tour: number) => effetEvenement(etatFactice(), 'batterie-menager').facteurBatterie * (40 - tour);
    const lachee = effetEvenement(etatFactice({ historique: [bilan(24, 'batterie-garder')] }), 'batterie-finir').facteurBatterie;
    const garder = (tour: number) => Math.min(6, 40 - tour) + lachee * Math.max(0, 34 - tour);
    expect(menager(24)).toBeGreaterThan(garder(24));
    expect(menager(33)).toBeLessThan(garder(33));
  });
});
