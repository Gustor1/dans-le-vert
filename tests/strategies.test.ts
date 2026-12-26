import { describe, expect, it, vi } from 'vitest';
import {
  foyerDe, LISTE_FOYERS, NB_TOURS, TOUR_INVESTIR, choixParDefaut, confort, empechement, jouer, nouvellePartie, penible, saisonDuTour,
  type Achat, type FoyerId, type Meteo, type Saison,
} from '../src/moteur/index';
import { meteoDuTour } from '../src/moteur/alea';
import { bonneStrategie, decisionsCles } from '../src/strategies/index';
import { apercu, heuresUtiles } from '../src/strategies/apercu';
import { meilleurReglage, planDuFoyer, probabilitesMeteo } from '../src/strategies/bonne';
import { peserDecisions, prixHumain } from '../src/strategies/decisions';
import { APPAREILS, HEURES, assainir, hasard, jouerPartie, optionParDefaut } from '../src/strategies/partie';
import { STRATEGIES } from '../src/strategies/politiques';

vi.setConfig({ testTimeout: 60000 });

const IDS: FoyerId[] = LISTE_FOYERS.map((f) => f.id);
const SAISONS: Saison[] = ['ete', 'hiver'];

it('le meilleur plan d\'achats n\'est pas le même partout', () => {
  expect(new Set(IDS.map((f) => JSON.stringify(planDuFoyer(f)))).size).toBeGreaterThan(1);
});

describe('réglages', () => {
  it('aperçu et vraie partie comptent les mêmes euros, événements et achats compris', () => {
    for (const foyer of IDS) for (const graine of [2, 5]) {
      const alea = hasard(graine);
      const parmi = <T>(l: readonly T[]): T => l[Math.floor(alea() * l.length)]!;
      let etat = nouvellePartie(graine, foyer);
      while (etat.tour < NB_TOURS) {
        const c = assainir(etat, {
          appareils: { machine: parmi(HEURES), ballon: parmi(HEURES), voiture: parmi(HEURES) }, batterie: parmi(['garder', 'vendre'] as const),
          achats: parmi<Achat[]>([[], [], ['panneau'], ['batterie'], ['kit', 'visite']]), evenement: etat.evenement ? parmi(etat.evenement.options).id : null,
        });
        const meteo: Meteo = meteoDuTour(graine, etat.tour, saisonDuTour(etat.tour), etat.evenement?.type ?? null).reelle;
        const r = jouer(etat, c, { phrase: false });
        expect(apercu(etat, c.achats, c.evenement, { [meteo]: 1 }).gain(c.appareils, c.batterie)).toBeCloseTo(r.bilan.gain, 6);
        etat = r.etat;
      }
    }
  });

  it('les heures utiles sont peu nombreuses, jamais pénibles ni impossibles', () => {
    for (const foyer of IDS) for (const saison of SAISONS) for (const a of APPAREILS) {
      const l = heuresUtiles(foyer, a, saison);
      expect(l.length, `${foyer} ${a} ${saison}`).toBeGreaterThan(0);
      expect(l.length).toBeLessThan(18);
      for (const h of l) {
        expect(penible(foyer, a, saison, h)).toBe(false);
        expect(empechement({ foyer, moral: 0 }, a, saison, h)).toBeNull();
      }
    }
  });

  it('la recherche courte vaut la recherche complète, à quelques euros près', () => {
    for (const foyer of IDS) for (const tour of [0, 1, 12, 13]) for (const puissance of [0.5, 2.5, 4.5]) {
      const etat = { ...nouvellePartie(3, foyer), tour, puissance, voiture: tour > 9 };
      const poids = probabilitesMeteo(etat), saison = saisonDuTour(tour);
      const vue = apercu(etat, [], null, poids);
      const court = meilleurReglage(etat, null, null, poids);
      const permis = (a: (typeof APPAREILS)[number]) =>
        HEURES.filter((h) => Number.isInteger(h) && !penible(foyer, a, saison, h) && !empechement({ foyer, moral: 0 }, a, saison, h));
      let mieux = -Infinity;
      for (const machine of permis('machine')) for (const ballon of permis('ballon')) for (const voiture of etat.voiture ? permis('voiture') : [court.heures.voiture]) {
        mieux = Math.max(mieux, vue.note({ machine, ballon, voiture }, 'garder'));
      }
      expect(vue.note(court.heures, court.batterie), `${foyer}, tour ${tour}, ${puissance} kWc`).toBeGreaterThan(mieux - 15);
    }
  });
});

describe('bonneStrategie', () => {
  it('rend 41 comptes et 40 choix jouables, qui redonnent les mêmes comptes, sans heure pénible', () => {
    for (const foyer of IDS) {
      const { comptes, choix } = bonneStrategie(7, foyer);
      expect(comptes).toHaveLength(NB_TOURS + 1);
      expect(choix).toHaveLength(NB_TOURS);
      let etat = nouvellePartie(7, foyer);
      expect(comptes[0]).toBe(etat.compte);
      expect(choix.findIndex((c) => c.achats.length)).toBeGreaterThanOrEqual(TOUR_INVESTIR);
      choix.forEach((c, i) => {
        for (const a of APPAREILS) if (a !== 'voiture' || etat.voiture) expect(penible(etat.foyer, a, saisonDuTour(i), c.appareils[a])).toBe(false);
        etat = jouer(etat, c, { phrase: false }).etat;
        expect(etat.compte).toBeCloseTo(comptes[i + 1]!, 6);
      });
    }
  });

  it('rend toujours la même chose, quel que soit ce qui a été calculé avant', () => {
    const avant = bonneStrategie(11, 'weber');
    bonneStrategie(12, 'weber');
    bonneStrategie(11, 'diallo');
    expect(bonneStrategie(11, 'weber')).toEqual(avant);
  });

  it('ne lit que la prévision : les probabilités somment à 1 et suivent la confiance', () => {
    const etat = nouvellePartie(3);
    const p = probabilitesMeteo(etat);
    expect(p.soleil + p.nuages + p.gris).toBeCloseTo(1, 9);
    expect(p[etat.prevision.meteo]).toBeCloseTo(etat.prevision.confiance, 9);
  });

  it('ne triche pas : même prévision affichée, autre météo cachée, même choix', () => {
    for (const foyer of IDS) {
      const prevision = nouvellePartie(3, foyer).prevision;
      const choix = new Map<Meteo, string>();
      for (let g = 1; choix.size < 3; g++) {
        const reelle = meteoDuTour(g, 0, 'ete', null).reelle;
        if (choix.has(reelle)) continue;
        const etat = { ...nouvellePartie(g, foyer), prevision };
        choix.set(reelle, JSON.stringify(meilleurReglage(etat, 'panneau', null, probabilitesMeteo(etat))));
      }
      expect(new Set(choix.values()).size).toBe(1);
    }
  });
});

describe('decisionsCles', () => {
  /** Jamais une heure pénible ou impossible conseillée ; et si quelqu'un y perd, le texte le dit. */
  function verifierConseil(foyer: FoyerId, titre: string, texte: string, vecus: FoyerId[]): void {
    const m = /à (minuit|(\d+)\u00a0h(\u00a030)?)( plutôt qu'à (minuit|(\d+)\u00a0h(\u00a030)?))?/.exec(texte)!;
    const heure = m[1] === 'minuit' ? 0 : Number(m[2]) + (m[3] ? 0.5 : 0);
    const autre = m[5] === undefined ? null : m[5] === 'minuit' ? 0 : Number(m[6]) + (m[7] ? 0.5 : 0);
    const a = titre.includes('machine') ? 'machine' : titre.includes('chauffe-eau') ? 'ballon' : 'voiture';
    const saison: Saison = titre.includes('été') ? 'ete' : 'hiver';
    const conseil = texte.includes("t'aurait rapporté");
    if (conseil) {
      expect(vecus.some((f) => !penible(f, a, saison, heure)), texte).toBe(true);
      expect(empechement({ foyer, moral: 0 }, a, saison, heure), texte).toBeNull();
    }
    // La famille change en 20 ans : ce qui gêne quelqu'un du début à la fin doit être dit.
    const prix = vecus.map((f) => prixHumain(f, a, saison, heure));
    const moinsBien = autre === null || vecus.every((f) => confort(f, a, saison, heure) < confort(f, a, saison, autre));
    if (prix.every((x) => x) && (moinsBien || !conseil)) expect(texte).toMatch(/Mais (le bruit réveille|l'eau est)/);
  }

  it('rend 2 décisions lisibles pour chaque façon de jouer, dans chaque famille', () => {
    let heures = 0;
    for (const foyer of IDS) for (const s of STRATEGIES) for (const graine of [1, 2]) {
      const { historique } = jouerPartie(graine, s.creer(graine), foyer);
      const d = decisionsCles(historique, graine, foyer);
      expect(d, `${foyer}, ${s.nom}, graine ${graine}`).toHaveLength(2);
      for (const x of d) {
        expect(x.tour).toBeGreaterThanOrEqual(0);
        expect(x.tour).toBeLessThan(NB_TOURS);
        expect(Number.isFinite(x.impact)).toBe(true);
        expect(x.texte).toMatch(/\d.*€/);
        expect(x.texte.replace(/« [^»]* »/g, '')) // les titres cités ont leurs propres mots
          .not.toMatch(/NaN|undefined|[—–]|à midi|le soir|la nuit|semestre|6 mois/);
        expect(x.texte.length, x.texte).toBeLessThan(170);
        if (/^(Lancer|Recharger)/.test(x.texte)) {
          heures++;
          expect(x.texte).toMatch(/à (\d+\u00a0h|minuit)/);
          verifierConseil(foyer, x.titre, x.texte, [...new Set(historique.map((b) => b.foyer))]);
        }
      }
      expect(d[0]!.titre).not.toBe(d[1]!.titre);
    }
    expect(heures).toBeGreaterThan(5);
  });

  it('nomme les gens que l\'heure dérange', () => {
    expect(prixHumain('diallo', 'machine', 'ete', 11)).toBe('le bruit réveille Awa');
    expect(prixHumain('martin', 'machine', 'ete', 13)).toBeNull();
    for (const foyer of IDS) for (const saison of SAISONS) for (const h of HEURES) for (const a of APPAREILS) {
      const p = prixHumain(foyer, a, saison, h);
      if (penible(foyer, a, saison, h)) expect(p).not.toBeNull();
      if (p) expect(foyerDe(foyer).gens.some((x) => p.includes(x))).toBe(true);
    }
  });

  it('accuse l\'achat raté, avec le même effet que la partie rejouée sans lui', () => {
    // Huit kWh de batterie pour un seul panneau : ils restent presque vides.
    let vus = 0;
    for (const foyer of IDS) for (const graine of [1, 3, 5]) {
      const partie = (sauf: number) => jouerPartie(graine, (e) => ({ ...choixParDefaut(e), achats: [3, 6].includes(e.tour) && e.tour !== sauf ? ['batterie', 'batterie'] : [] }), foyer);
      const avec = partie(-1), sans = partie(3);
      const d = decisionsCles(avec.historique, graine, foyer).find((x) => x.tour === 3 && x.titre.startsWith('Ta batterie, année'));
      if (!d) continue; // d'autres décisions ont compté plus
      vus++;
      expect(d.impact).toBeLessThan(-500);
      expect(Math.abs(d.impact - (avec.etat.compte - sans.etat.compte))).toBeLessThan(1);
      expect(d.texte).toContain("s'est pas remboursée");
    }
    expect(vus).toBeGreaterThan(0);
  });

  it('rejoue juste : l\'impact d\'une heure est la vraie différence entre les deux parties', () => {
    let vus = 0;
    for (const foyer of IDS) for (const graine of [1, 2, 3]) {
      const partie = (h: number) => jouerPartie(graine, (e) => {
        const c = choixParDefaut(e);
        return { ...c, appareils: { ...c.appareils, ballon: e.tour % 2 === 0 ? h : 18 }, evenement: optionParDefaut(e) };
      }, foyer);
      const joue = partie(18);
      const d = peserDecisions(joue.historique, graine, foyer).candidates.find((x) => x.titre === "Ton chauffe-eau, l'été" && x.texte.includes("plutôt qu'à 18\u00a0h"));
      if (!d) continue; // d'autres décisions ont compté plus
      vus++;
      const m = /à (?:minuit|(\d+)\u00a0h(\u00a030)?) plutôt qu'à 18\u00a0h/.exec(d.texte)!;
      expect(Math.abs(d.impact - (joue.etat.compte - partie(Number(m[1] ?? 0) + (m[2] ? 0.5 : 0)).etat.compte))).toBeLessThan(1);
      expect(d.impact).toBeLessThan(0);
    }
    expect(vus).toBeGreaterThan(0);
  });
});
