// Enchaîne les écrans : titre, matin, journée, soir, fin. Aucun calcul d'énergie ici.
import { ARRETS, FOYERS, TOURS_POINT, TOUR_DEFIS, aVecu, defis, foyerDe, LISTE_FOYERS, NB_TOURS, TOUR_INVESTIR, accepter, anneeDuTour, appareilDuFoyer, choixParDefaut, coutsAppareil, jouer, nouvellePartie, preparer, recouvrement, saisonDuTour, soucheDe } from '../moteur';
import type { Appareil, Bilan, Choix, Etat, FluxPeriode, FoyerId, ModeBatterie } from '../moteur/types';
import { suiteEvenement } from '../evenements';
import { creerScene } from '../scene';
import type { VueMaison } from '../scene/types';
import { sons } from '../son';
import { creerCompteur } from './compteur';
import { creerFamille } from './famille';
import { creerMaison } from './maison';
import { creerPoint } from './point';
import { noterRecord } from './records';
import { preparerReperes } from './reperes';
import { cetteSaison, deA, euros, eurosSignes, gainAffiche, kwh, nomSaison } from './format';
import { calendrier, panneauAvance, panneauDefis, panneauEvenement, panneauFoyers, panneauJournee, panneauMatin, panneauSoir, panneauTitre, type ReglagesMatin } from './panneaux';
import { pictos } from './pictos';
import { creerRuban } from './ruban';
import { ecrirePartie, lirePartie, oublierPartie, type Reprise } from './sauvegarde';

const DUREE_JOURNEE = 4000;
/** Le temps de lire ce que la réponse a changé. */
const LECTURE_MS = 3600;
/** Temps d'une saison quand les années défilent ; plus vite pour la dernière ligne droite. */
const SAISON_MS = 600, SAISON_FIN_MS = 230;
/** Arrêts où l'on commence par la question de l'achat, sans nouveauté à découvrir. */
const ARRETS_ACHAT: readonly number[] = [3, 6];
/** Surprises qui reviennent : la même réponse que la dernière fois. Tout le reste mérite une vraie décision. */
const REVIENNENT: readonly string[] = ['canicule', 'hiver-gris', 'hausse-prix', 'salissure'];
/** Une nouveauté par tour. La voiture, elle, arrive quand le moteur le décide. */
const TOUR_BALLON = 1, TOUR_BATTERIE = 2;
type Phase = 'titre' | 'foyer' | 'evenement' | 'defis' | 'matin' | 'journee' | 'soir' | 'avance';

/** Ce qu'on voit de la maison. `cle` : l'événement du matin, dont l'objet est déjà là quand on en parle. */
const vueMaison = (e: Etat, cle?: string): VueMaison => ({
  panneaux: e.panneaux, batterie: e.batterieNeuve, pilotage: e.pilotage, voiture: e.voiture,
  arbre: cle === 'arbre' || (e.interne.ombre ?? 1) < 1, clim: aVecu(e.foyer, 'clim'),
  velo: cle === 'velo' || e.historique.some((b) => b.choix.evenement?.startsWith('velo-')),
});

export function lancerJeu(racine: HTMLElement): void {
  racine.innerHTML = `
    <main class="jeu" data-phase="titre">
      <div class="scene"></div>
      <h1 class="affiche-titre">Dans<br>le vert</h1>
      <div class="compteur-place"></div>
      <button class="son" type="button"></button>
      <section class="planche" aria-label="Tes choix"><div class="famille" role="group" aria-label="Ta famille"></div><div class="planche-corps"></div></section>
      <p class="hors-ecran" aria-live="polite"></p>
    </main>
    <div class="plein" hidden></div>`;
  const trouver = <T extends HTMLElement>(s: string): T => racine.querySelector<T>(s)!;
  const cadre = trouver('.jeu');
  const corps = trouver('.planche-corps');
  const annonce = trouver('.hors-ecran');
  const plein = trouver('.plein');
  const boutonSon = trouver<HTMLButtonElement>('.son');
  const scene = creerScene(trouver('.scene'));
  const famille = creerFamille(trouver('.famille'));
  const compteur = creerCompteur(trouver('.compteur-place'));

  let etat!: Etat;
  let choix!: Choix;
  let choixJoues: Choix[] = [];
  /** tour où la voiture est arrivée */
  let tourVoiture: number | null = null;
  let passer: (() => void) | null = null;
  /** ce que les années passées toutes seules ont rapporté, à dire au prochain arrêt */
  let resume: string | null = null;
  /** le joueur a déjà vu la page des achats à cet arrêt */
  let achatsVus = false;
  let defisVus = false, pointVu = false;
  /** heures corrigées d'avance pour la saison suivante (« Le point ») */
  let aVenir: { tour: number; appareils: Partial<Record<Appareil, number>> } | null = null;
  /** le joueur a remonté le temps depuis l'écran de fin : d'où il repart, et son premier résultat */
  let reprise: Reprise | null = null;
  /** la décision à revoir est un achat : on ouvre Ma maison */
  let versAchats = false;
  /** le joueur a demandé une pause pendant que les années défilent */
  let pause = false;
  /** après la réponse à un événement : le matin, ou la suite des années */
  let suite: () => void = matin;

  // --- affichage commun ---
  function afficher(phase: Phase, html: string, focus = true): void {
    cadre.dataset.phase = phase;
    corps.innerHTML = html;
    // relance l'entrée du panneau ; l'animation ignore aussi un double toucher venu de l'écran précédent
    corps.classList.remove('entre');
    void corps.offsetWidth;
    corps.classList.add('entre');
    if (focus) corps.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  function majSon(): void {
    boutonSon.innerHTML = sons.actif ? pictos.sonActif : pictos.sonCoupe;
    boutonSon.setAttribute('aria-label', 'Sons');
    boutonSon.setAttribute('aria-pressed', String(sons.actif));
  }
  function maison(anime = false): void {
    scene.reglerMaison(vueMaison(etat, etat.evenement?.cle), anime);
  }
  function decor(): void {
    scene.reglerMatin(saisonDuTour(etat.tour), etat.prevision.meteo);
  }

  // --- partie ---
  function demarrer(graine: number, foyer: FoyerId, dejaJoues: Choix[] = []): void {
    etat = nouvellePartie(graine, foyer);
    choixJoues = [];
    tourVoiture = null;
    resume = null;
    achatsVus = defisVus = pointVu = false;
    aVenir = null;
    reprise = null;
    versAchats = false;
    for (const c of dejaJoues) {
      avancer(jouer(etat, c).etat);
      choixJoues.push(c);
    }
    choix = repris();
    void preparerReperes(graine, foyer);
    compteur.regler(etat.compte);
    maison();
    decor();
  }
  function garderPartie(): void {
    ecrirePartie({ foyer: soucheDe(etat.foyer), graine: etat.graine, choix: choixJoues, ...(reprise ? { reprise } : {}) });
  }
  /** Remonte le temps : même famille, même météo, et tout ce qui suit ce tour est à rejouer. */
  function revenir(tour: number, achat: boolean): void {
    const depart = { tour, score: etat.compte };
    demarrer(etat.graine, soucheDe(etat.foyer), choixJoues.slice(0, tour));
    reprise = depart;
    versAchats = achat;
    defisVus = true;
    sons.jouer('matin');
    matin();
  }
  const auRetour = (): string | null => (reprise?.tour === etat.tour
    ? `Retour en année ${anneeDuTour(etat.tour)}. La première fois : ${eurosSignes(reprise.score)}.` : null);
  function avancer(suite: Etat): void {
    etat = suite;
    if (etat.voiture) tourVoiture ??= etat.tour;
  }
  /** Les réglages repris au matin : ceux de la même saison un an plus tôt, sinon les derniers. Ni achat ni réponse à un événement. */
  function repris(): Choix {
    const dernier = choixJoues.at(-1);
    if (!dernier) return { ...choixParDefaut(etat), evenement: null };
    const anDernier = choixJoues.at(-2);
    // un appareil que le joueur ne réglait pas encore l'an dernier garde son dernier réglage
    const depuis: Record<Appareil, number> = { machine: 0, ballon: TOUR_BALLON, voiture: tourVoiture ?? NB_TOURS };
    const appareils = { ...dernier.appareils };
    if (anDernier) for (const a of Object.keys(depuis) as Appareil[]) if (etat.tour - 2 >= depuis[a]) appareils[a] = anDernier.appareils[a];
    return {
      appareils: accepter(etat, aVenir?.tour === etat.tour ? { ...appareils, ...aVenir.appareils } : appareils),
      batterie: anDernier && etat.tour - 2 >= TOUR_BATTERIE ? anDernier.batterie : dernier.batterie,
      achats: [], evenement: null,
    };
  }
  function choisirFoyer(): void {
    const voulu = new URLSearchParams(location.search).get('famille');
    const foyer = LISTE_FOYERS.find((f) => f.id === voulu);
    if (foyer) commencer(foyer.id);
    else afficher('foyer', panneauFoyers());
  }
  function commencer(foyer: FoyerId): void {
    demarrer(nouvelleGraine(), foyer);
    sons.jouer('matin');
    matin();
  }

  function matin(): void {
    if (etat.evenement && choix.evenement === null) {
      suite = matin;
      afficher('evenement', panneauEvenement(etat, etat.evenement));
      return;
    }
    if (etat.tour === TOUR_DEFIS && !defisVus) return afficher('defis', panneauDefis(etat));
    if (TOURS_POINT.includes(etat.tour) && !pointVu) return lePoint();
    if ((ARRETS_ACHAT.includes(etat.tour) || versAchats) && !achatsVus) return investir();
    const { etat: vu, depense } = preparer(etat, choix);
    const r = reglages(vu);
    afficher('matin', panneauMatin(vu, choix, r, depense - (etat.evenement?.options.find((o) => o.id === choix.evenement)?.cout ?? 0)));
    const place = corps.querySelector<HTMLElement>('.ruban-place');
    if (place) creerRuban(place, {
      etat: vu, saison: saisonDuTour(etat.tour), appareils: r.appareils, heures: choix.appareils,
      touche: etat.tour === 0 ? null : voitureNouvelle() ? 'voiture' : 'pire',
      couts: (a, heures) => coutsAppareil(vu, heures, a, choix.batterie),
      bouger: (a, h) => {
        choix = { ...choix, appareils: { ...choix.appareils, [a]: h } };
        reaction = reagir(a);
      },
      poser: (a, raison) => {
        sons.jouer('clic');
        annonce.textContent = [raison, reaction || reagir(a)].filter(Boolean).join(' ');
      },
    });
    reaction = reagir();
  }
  /** L'état du matériel et les achats, par-dessus le matin. */
  function investir(): void {
    achatsVus = true;
    versAchats = false;
    const intro = auRetour() ?? (etat.tour === TOUR_INVESTIR ? 'Un achat coûte tout de suite, puis rapporte chaque année. Tu peux revenir ici quand tu veux.'
      : etat.tour >= 20 ? `Il reste ${Math.ceil((NB_TOURS - etat.tour) / 2)}\u00a0ans : un gros achat aura du mal à se rembourser.` : (resume ?? 'Agrandis, remplace, entretiens. Ou garde ton argent.'));
    couche((hote, fermer) => creerMaison(hote, {
      etat, choix, intro,
      changer: (achats) => { choix = { ...choix, achats }; sons.jouer('clic'); },
      fermer: () => { fermer(); matin(); },
    }));
  }
  /** Tous les quatre ans : à quel rythme on avance, et ce qu'on peut corriger d'un geste. */
  function lePoint(): void {
    pointVu = true;
    const vu = preparer(etat, choix).etat;
    const demain = { ...vu, tour: vu.tour + 1 };
    couche((hote, fermer) => creerPoint(hote, {
      etat: vu, intro: auRetour() ?? resume,
      reglages: () => ({
        choix,
        prochain: { ...choix, appareils: accepter(demain, { ...(choixJoues.at(-1) ?? choix).appareils, ...(etat.voiture && etat.tour - 1 < (tourVoiture ?? 0) ? { voiture: choix.appareils.voiture } : {}), ...aVenir?.appareils }) },
      }),
      corriger: (l) => {
        sons.jouer('clic');
        for (const c of l) {
          if (c.tour === etat.tour) choix = { ...choix, appareils: { ...choix.appareils, [c.appareil]: c.a } };
          else aVenir = { tour: c.tour, appareils: { ...aVenir?.appareils, [c.appareil]: c.a } };
        }
      },
      investir: () => { fermer(); investir(); },
      fermer: () => { fermer(); matin(); },
    }));
  }
  let reaction = '';
  /** La famille réagit aux choix du matin, avant même de lancer la journée. */
  function reagir(a: Appareil | null = null): string {
    const vu = preparer(etat, choix).etat;
    return famille.montrer({
      etat: vu, heures: choix.appareils, appareils: vu.pilotage ? [] : reglages(vu).appareils,
      evenement: choix.evenement, saison: saisonDuTour(etat.tour), touche: a,
    });
  }

  function reglages(vu: Etat = etat): ReglagesMatin {
    const { tour } = etat;
    return {
      appareils: tour < TOUR_BALLON ? ['machine'] : etat.voiture ? ['machine', 'ballon', 'voiture'] : ['machine', 'ballon'],
      batterie: tour >= TOUR_BATTERIE,
      investir: tour >= TOUR_INVESTIR,
      automatique: vu.pilotage,
      bulle: bulle(),
    };
  }
  function bulle(): string | null {
    const f = foyerDe(etat.foyer), retour = auRetour();
    if (retour) return retour;
    switch (etat.tour) {
      case 0: return `Laver coûte plus ou moins cher selon l'heure : vert, pas cher ; rouge, cher. Mais la nuit, la machine réveille ${f.sommeil[0]!.qui}.`;
      case TOUR_BALLON: return JSON.stringify(f.heuresCreuses.ete) === JSON.stringify(f.heuresCreuses.hiver)
        ? 'Voici le chauffe-eau. Les gouttes sont les douches : garde-les chaudes.'
        // les heures ont bougé, pas la machine : c'est la première chose à voir
        : machineHorsCreuses() ? 'Les heures creuses ont bougé : déplace ta machine ! Et avec le chauffe-eau, garde les douches chaudes.'
          : 'Les heures creuses ont changé de place. Voici le chauffe-eau : les gouttes sont les douches, garde-les chaudes.';
      case TOUR_BATTERIE: return 'Voici ta petite batterie, pour le soleil en trop.';
      default: if (etat.evenement?.change && !etat.pilotage) return 'La maison a changé : vérifie qui dort, qui se douche, et règle tes heures.';
        return voitureNouvelle() && !etat.pilotage
        ? `La voiture électrique est là. ${f.porteParole.voiture} la prend ${f.voitureAbsente.map((p) => deA(p.debut, p.fin)).join(' et ')}.` : ARRETS_ACHAT.includes(etat.tour) || TOURS_POINT.includes(etat.tour) ? null : resume;
    }
  }
  const machineHorsCreuses = (): boolean => {
    const f = foyerDe(etat.foyer), saison = saisonDuTour(etat.tour);
    return recouvrement(choix.appareils.machine, appareilDuFoyer(f, 'machine', saison).duree, f.heuresCreuses[saison]) === 0;
  };
  const voitureNouvelle = (): boolean => etat.voiture && etat.tour === tourVoiture;

  /** Prépare le tour suivant : décor du matin et réglages repris. */
  function tourSuivant(garder = false): void {
    if (!garder) choix = repris();
    achatsVus = pointVu = false;
    maison(true); // une voiture a pu arriver
    decor();
    sons.jouer('matin');
  }

  /** La même réponse que la dernière fois, si cet événement est déjà arrivé. */
  function reponseConnue(): string | null {
    if (!etat.evenement || !REVIENNENT.includes(etat.evenement.cle)) return null;
    const options = etat.evenement?.options.map((o) => o.id) ?? [];
    return [...choixJoues].reverse().find((c) => c.evenement !== null && options.includes(c.evenement))?.evenement ?? null;
  }
  const attendre = (ms: number): Promise<void> => new Promise((ok) => {
    const t = setTimeout(ok, ms);
    passer = () => { clearTimeout(t); ok(); };
  });
  /** Après le soir : la saison suivante, ou les années qui défilent jusqu'au prochain arrêt. */
  let debutAvance = { tour: 0, compte: 0 };
  function continuer(): void {
    resume = null;
    debutAvance = { tour: etat.tour, compte: etat.compte };
    pause = false;
    void avancerLeTemps();
  }
  async function avancerLeTemps(): Promise<void> {
    let vite = false;
    const fin = etat.tour > ARRETS.at(-1)!;
    const ouvrir = (): void => {
      afficher('avance', panneauAvance(true), false);
      corps.querySelector('.cal-gain')!.textContent = gagne();
    };
    const gagne = (): string => `${eurosSignes(Math.round(etat.compte) - Math.round(debutAvance.compte))} depuis l'année ${anneeDuTour(debutAvance.tour)}`;
    if (!pause && etat.tour < NB_TOURS && !ARRETS.includes(etat.tour)) ouvrir();
    while (!pause && etat.tour < NB_TOURS && !ARRETS.includes(etat.tour)) {
      choix = repris();
      if (etat.evenement) {
        const connue = reponseConnue();
        if (connue === null) {
          passer = null;
          // la maison n'est plus la même : on repasse par les réglages
          suite = etat.evenement.change ? () => { tourSuivant(true); matin(); } : () => void avancerAvecReponse();
          sons.jouer('matin');
          maison();
          decor();
          afficher('evenement', panneauEvenement(etat, etat.evenement));
          reagir();
          return;
        }
        choix = { ...choix, evenement: connue };
        corps.querySelector('.cal-note')!.textContent = `${etat.evenement.titre} : même réponse que la dernière fois.`;
      }
      vite = await uneSaison(vite, fin ? SAISON_FIN_MS : SAISON_MS, gagne, ouvrir);
    }
    pause = false;
    passer = null;
    if (etat.tour >= NB_TOURS) {
      if (cadre.dataset.phase !== 'avance') ouvrir();
      corps.querySelector('.actions')!.innerHTML = '<button type="button" class="plaque" data-action="terminer">Voir mes 20 ans</button>';
      corps.querySelector<HTMLElement>('.plaque')!.focus({ preventScroll: true });
      return;
    }
    if (etat.tour > debutAvance.tour) {
      // les dépenses à part : sinon un achat ressemble à une perte
      const passees = etat.historique.slice(debutAvance.tour);
      const depense = passees.reduce((s, b) => s + b.depense, 0), gain = passees.reduce((s, b) => s + b.gain, 0);
      resume = `${duree(etat.tour - debutAvance.tour)} avec tes réglages : ${eurosSignes(gain)}${depense >= 1 ? `, et ${euros(depense)} dépensés` : ''}.`;
    }
    tourSuivant();
    matin();
  }
  async function avancerAvecReponse(): Promise<void> {
    const reponse = choix;
    pause = false;
    afficher('avance', panneauAvance(etat.tour < NB_TOURS - 1), false);
    const dit = reponse.evenement ? suiteEvenement(etat, reponse.evenement) : null;
    if (dit) corps.querySelector('.cal-note')!.textContent = `${dit}.`;
    await uneSaison(false, dit ? LECTURE_MS : SAISON_MS, () => '', () => undefined, reponse);
    await avancerLeTemps();
  }
  const duree = (tours: number): string => (tours < 2 ? 'Une saison a passé' : tours < 4 ? 'Un an a passé' : `${Math.floor(tours / 2)} ans ont passé`);
  /** Joue une saison sans animation de la journée. Rend vrai si le joueur a demandé à passer. */
  async function uneSaison(vite: boolean, ms: number, gagne: () => string, rouvrir: () => void, voulu: Choix = choix): Promise<boolean> {
    decor();
    const r = jouer(etat, voulu, { phrase: false });
    const [an, saison] = calendrier(r.bilan.annee, r.bilan.saison);
    corps.querySelector('.cal-an')!.textContent = an;
    corps.querySelector('.cal-saison')!.textContent = saison;
    choixJoues.push(voulu);
    avancer(r.etat);
    garderPartie();
    corps.querySelector('.cal-gain')!.textContent = gagne();
    void compteur.animer(etat.compte, vite ? 200 : Math.min(ms, 1200));
    if (r.bilan.passageAuVert) {
      annonce.textContent = `Année ${r.bilan.annee} : ton compte passe dans le vert !`;
      corps.querySelector('.cal-gain')!.textContent = 'Tout est remboursé !';
      await fete();
      rouvrir();
    } else if (!vite) {
      let saute = false;
      const attente = attendre(ms);
      const couper = passer!;
      passer = () => { saute = true; couper(); };
      await attente;
      return saute;
    }
    return vite;
  }
  /** Le compteur descend au milieu de la scène le temps de la fête. */
  async function fete(): Promise<void> {
    sons.jouer('vert');
    cadre.classList.add('fete');
    await compteur.celebrer().finally(() => cadre.classList.remove('fete'));
  }

  async function journee(): Promise<void> {
    const voitureAvant = etat.voiture;
    const avant = etat;
    const regles = reglages(preparer(etat, choix).etat).appareils;
    const { etat: apres, bilan } = jouer(etat, choix);
    choixJoues.push(choix);
    avancer(apres);
    garderPartie();

    afficher('journee', panneauJournee(bilan), false);
    const achete = bilan.choix.achats.length > 0 || etat.panneaux !== avant.panneaux || etat.batterieNeuve !== avant.batterieNeuve;
    if (achete || bilan.choix.evenement) scene.reglerMaison({ ...vueMaison(etat), voiture: voitureAvant }, true);
    if (achete) {
      sons.jouer('achat');
    } else {
      sons.jouer('journee');
    }
    const cumul: Record<string, number> = {};
    const facteur = bilan.jour.consommee > 0 ? bilan.semestre.consommee / bilan.jour.consommee : 0;
    const lecture = scene.jouerJournee(bilan, {
      dureeMs: DUREE_JOURNEE,
      surPeriode: (p) => suivrePeriode(p, cumul, facteur),
    });
    // le délai évite que le toucher sur « Lancer » passe aussitôt la journée
    const attente = setTimeout(() => { passer = () => { sons.arreter(); lecture.passer(); }; }, 250);
    await lecture.fini;
    clearTimeout(attente);
    passer = null;
    compteur.vitesse(0);
    soir(bilan, avant, regles);
  }

  function suivrePeriode(p: FluxPeriode, cumul: Record<string, number>, facteur: number): void {
    if (cadre.dataset.phase !== 'journee') return;
    const ajout: Record<string, number> = {
      solaireUtilisee: p.panneauxVersMaison + p.batterieVersMaison,
      stockee: p.panneauxVersBatterie, vendue: p.panneauxVersReseau, achetee: p.reseauVersMaison,
    };
    for (const li of corps.querySelectorAll<HTMLElement>('[data-moment]')) {
      li.classList.toggle('actif', li.dataset.moment === p.periode);
    }
    for (const li of corps.querySelectorAll<HTMLElement>('[data-energie]')) {
      const cle = li.dataset.energie!;
      const plus = (ajout[cle] ?? 0) * facteur;
      cumul[cle] = (cumul[cle] ?? 0) + plus;
      li.classList.toggle('actif', plus >= 0.5);
      li.querySelector('[data-valeur]')!.textContent = kwh(cumul[cle]);
    }
    // le disque tourne à l'endroit quand on achète, à l'envers quand on vend
    const net = p.reseauVersMaison - p.panneauxVersReseau;
    compteur.vitesse(Math.sign(net) * Math.min(4, 0.6 + Math.abs(net)));
  }

  function soir(b: Bilan, avant: Etat, regles: Appareil[]): void {
    afficher('soir', panneauSoir(b, { bouton: ARRETS.includes(etat.tour) ? 'Saison suivante' : 'Avancer dans le temps' }));
    const dit = famille.montrer({
      etat: preparer(avant, b.choix).etat, heures: b.heures, appareils: etat.pilotage ? [] : regles,
      evenement: b.choix.evenement, saison: b.saison, obtenu: b.moralApres, vert: b.passageAuVert, bilan: b,
    });
    annonce.textContent = `${eurosSignes(gainAffiche(b))} ${cetteSaison(b.saison)}. Ton compte est à ${eurosSignes(b.compteApres)}, ${b.compteApres < 0 ? 'dans le rouge' : 'dans le vert'}. ${b.phrase} ${dit}`;
    void compteur.animer(b.compteApres, 1100);
    if (b.passageAuVert) {
      void fete();
    } else {
      sons.jouer(b.gain >= 0 ? 'gain' : 'perte');
    }
  }

  async function terminer(): Promise<void> {
    const finale = etat, souche = soucheDe(etat.foyer);
    const [{ creerEcranFin, ecranAttente }, { decisionsCles }, { partagerResultat, preparerPartage }] =
      await Promise.all([import('../fin'), import('../strategies'), import('../partage')]);
    ouvrirPlein(() => undefined);
    await ecranAttente(plein);
    const { bonne, scenarios } = await preparerReperes(finale.graine, souche);
    const decisions = decisionsCles(finale.historique, finale.graine, souche);
    const bilanDefis = defis(finale);
    // une partie reprise en connaissant la suite ne bat pas de record
    const record = reprise ? null : noterRecord(souche, finale.compte, bilanDefis.filter((d) => d.etat === 'gagne').map((d) => d.id));
    void preparerPartage(finale);
    creerEcranFin(plein, {
      etat: finale, bonne, decisions, scenarios, defis: bilanDefis, record: record?.score ?? null, reprise,
      revenir: (d) => { fermerPlein(); revenir(d.tour, d.genre === 'achat'); },
      rejouer: () => { oublierPartie(); fermerPlein(); choisirFoyer(); },
      partager: () => partagerResultat(finale),
      atelier: () => void atelier(souche),
    });
  }

  // --- écrans plein cadre (calcul, fin) ---
  let retour: HTMLElement | null = null;
  function ouvrirPlein(remplir: (hote: HTMLElement) => void): void {
    retour = document.activeElement as HTMLElement | null;
    plein.replaceChildren();
    plein.hidden = false;
    cadre.inert = true;
    remplir(plein);
  }
  function fermerPlein(): void {
    plein.hidden = true;
    plein.replaceChildren();
    cadre.inert = false;
    retour?.focus({ preventScroll: true });
  }
  async function calcul(): Promise<void> {
    const { creerPageCalcul } = await import('./calcul');
    ouvrirPlein((hote) => creerPageCalcul(hote, fermerPlein));
  }

  /** Une page par-dessus tout le reste, même l'écran de fin, qu'on retrouve en la fermant. */
  function couche(creer: (hote: HTMLElement, fermer: () => void) => void): void {
    const avant = document.activeElement as HTMLElement | null;
    const inerte = cadre.inert;
    const hote = document.createElement('div');
    hote.className = 'plein';
    racine.append(hote);
    cadre.inert = plein.inert = true;
    creer(hote, () => {
      hote.remove();
      plein.inert = false;
      cadre.inert = inerte;
      avant?.focus({ preventScroll: true });
    });
  }
  async function atelier(foyer: FoyerId = 'martin'): Promise<void> {
    const { creerAtelier } = await import('./atelier');
    couche((hote, fermer) => creerAtelier(hote, fermer, () => void installation(foyer), foyer));
  }
  async function installation(foyer: FoyerId = 'martin'): Promise<void> {
    const { creerInstallation } = await import('./installation');
    couche((hote, fermer) => creerInstallation(hote, fermer, () => void atelier(foyer)));
  }

  // --- commandes ---
  const actions: Record<string, (b: HTMLElement) => void> = {
    jouer: choisirFoyer,
    foyer: (b) => { if (b.dataset.id && b.dataset.id in FOYERS) commencer(b.dataset.id as FoyerId); },
    reprendre: () => {
      const p = lirePartie()?.partie;
      if (!p) return choisirFoyer();
      demarrer(p.graine, p.foyer, p.choix);
      reprise = p.reprise ?? null;
      if (etat.tour >= NB_TOURS) void terminer(); else if (ARRETS.includes(etat.tour)) matin(); else continuer();
    },
    calcul: () => void calcul(),
    atelier: () => void atelier(),
    installation: () => void installation(),
    lancer: () => void journee(),
    passer: () => passer?.(),
    pause: () => { pause = true; passer?.(); },
    investir,
    'defis-vus': () => { defisVus = true; matin(); },
    reponse: (b) => { choix = { ...choix, evenement: b.dataset.id ?? null }; suite(); },
    suivant: continuer,
    terminer: () => void terminer(),
  };

  cadre.addEventListener('click', (ev) => {
    const cible = ev.target as Element;
    const bouton = cible.closest<HTMLElement>('[data-action]');
    if (bouton) {
      if (bouton.dataset.action !== 'passer') sons.jouer('clic');
      actions[bouton.dataset.action!]?.(bouton);
    } else if (!cible.closest('.son')) {
      passer?.();
    }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') passer?.(); });
  corps.addEventListener('change', (ev) => {
    const i = ev.target as HTMLInputElement;
    if (i.name === 'batterie') choix = { ...choix, batterie: i.value as ModeBatterie };
    else return;
    sons.jouer('clic');
  });
  boutonSon.addEventListener('click', () => { sons.basculer(); majSon(); });

  majSon();
  const garde = lirePartie();
  demarrer(nouvelleGraine(), 'martin');
  afficher('titre', panneauTitre({
    reprise: garde && (garde.etat.tour >= NB_TOURS ? 'voir la fin' : `${nomSaison(saisonDuTour(garde.etat.tour)).toLowerCase()}, année ${Math.floor(garde.etat.tour / 2) + 1}`),
  }), false);
  // liens directs, pratiques pour présenter : ?ecran=atelier ou ?ecran=installation
  const ecran = new URLSearchParams(location.search).get('ecran');
  if (ecran === 'atelier' || ecran === 'installation') actions[ecran]!(cadre);
}

function nouvelleGraine(): number {
  const g = Number(new URLSearchParams(location.search).get('graine'));
  return Number.isInteger(g) && g > 0 ? g : 1 + Math.floor(Math.random() * 2 ** 31);
}
