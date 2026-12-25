// Enchaîne les écrans : titre, matin, journée, soir, fin. Aucun calcul d'énergie ici.
import { NB_TOURS, accepter, choixParDefaut, jouer, nouvellePartie, offres, refuse, saisonDuTour } from '../moteur';
import type { Achat, Appareil, Bilan, Choix, Creneau, Etat, FluxPeriode, ModeBatterie } from '../moteur/types';
import { creerScene } from '../scene';
import { sons } from '../son';
import { creerCompteur } from './compteur';
import { creerFamille } from './famille';
import { ETAPE, TOURS_ESSAI } from './etape';
import { eurosSignes, gainAffiche, kwh, phraseDuPremierTour } from './format';
import { panneauAchats, panneauEvenement, panneauFinEssai, panneauJournee, panneauMatin, panneauSoir, panneauTitre, type ReglagesMatin } from './panneaux';
import { pictos } from './pictos';
import { ecrirePartie, lirePartie, oublierPartie } from './sauvegarde';

const DUREE_JOURNEE = 4000;
type Phase = 'titre' | 'evenement' | 'matin' | 'achats' | 'journee' | 'soir' | 'fin';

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
  let voitureVue = false;
  let passer: (() => void) | null = null;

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
    scene.reglerMaison({ panneaux: etat.panneaux, batterie: etat.batterieNeuve, pilotage: etat.pilotage, voiture: etat.voiture }, anime);
  }
  function decor(): void {
    scene.reglerMatin(saisonDuTour(etat.tour), etat.prevision.meteo);
  }

  // --- partie ---
  function demarrer(graine: number, dejaJoues: Choix[] = []): void {
    etat = nouvellePartie(graine);
    choixJoues = [];
    for (const c of dejaJoues.slice(0, NB_TOURS)) {
      etat = jouer(etat, c).etat;
      choixJoues.push(c);
    }
    voitureVue = etat.voiture;
    choix = repris();
    // Tour 1 : la machine part du matin, ni bon ni mauvais exemple, pour que le joueur la déplace lui-même.
    if (etat.tour === 0) choix = { ...choix, appareils: { ...choix.appareils, machine: 'matin' } };
    compteur.regler(etat.compte);
    maison();
    decor();
  }
  /** Les réglages du dernier tour, sans achat ni réponse à un événement passé. */
  function repris(): Choix {
    const dernier = choixJoues[choixJoues.length - 1];
    return dernier ? { ...dernier, appareils: accepter(etat, dernier.appareils), achat: null, evenement: null } : choixParDefaut(etat);
  }

  function matin(): void {
    if (ETAPE === 3 && etat.evenement && choix.evenement === null) {
      afficher('evenement', panneauEvenement(etat, etat.evenement));
      return;
    }
    const offre = offres(etat).find((o) => o.achat === choix.achat) ?? null;
    afficher('matin', panneauMatin(etat, choix, reglages(), offre));
    reagir();
  }
  /** La famille réagit aux choix du matin, avant même de lancer la journée. */
  function reagir(touche: Appareil | null = null): string {
    return famille.montrer({
      etat, heures: choix.appareils, appareils: etat.pilotage ? [] : reglages().appareils,
      evenement: choix.evenement, saison: saisonDuTour(etat.tour), touche,
    });
  }

  function reglages(): ReglagesMatin {
    const premier = etat.tour === 0;
    return {
      appareils: premier ? ['machine'] : etat.voiture ? ['machine', 'ballon', 'voiture'] : ['machine', 'ballon'],
      batterie: etat.tour >= 2,
      investir: ETAPE === 3 && etat.tour >= 3,
      automatique: etat.pilotage,
      refuse: (a, c) => refuse(etat.moral, a, saisonDuTour(etat.tour), c),
      bulle: premier ? 'Quand lancer ta machine ? Regarde aussi ce qu\'en dit ta famille.'
        : etat.tour === 1 ? 'Voici le chauffe-eau. Paul prend sa douche au réveil.'
        : etat.tour === 2 ? 'Voici ta petite batterie, pour le soleil en trop.'
        : ETAPE === 3 && etat.tour === 3 ? 'Tu peux investir. Chaque achat te replonge dans le rouge.'
        : voitureNouvelle() ? 'Ta voiture électrique est là. Nora part travailler avec.'
        : null,
    };
  }
  const voitureNouvelle = (): boolean => etat.voiture && !voitureVue;

  /** Prépare le tour suivant : décor du matin et réglages repris. */
  function tourSuivant(): void {
    choix = repris();
    maison(true); // une voiture a pu arriver
    decor();
    sons.jouer('matin');
  }

  async function journee(): Promise<void> {
    voitureVue = etat.voiture;
    const voitureAvant = etat.voiture;
    const avant = etat;
    const regles = reglages().appareils;
    const { etat: apres, bilan } = jouer(etat, choix);
    choixJoues.push(choix);
    // L'essai ne montre pas les surprises : un événement tiré resterait sans réponse et bloquerait la partie.
    etat = ETAPE === 3 ? apres : { ...apres, evenement: null };
    if (ETAPE === 3) ecrirePartie({ graine: etat.graine, choix: choixJoues });

    afficher('journee', panneauJournee(bilan), false);
    if (bilan.choix.achat) {
      scene.reglerMaison({ panneaux: etat.panneaux, batterie: etat.batterieNeuve, pilotage: etat.pilotage, voiture: voitureAvant }, true);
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

  function soir(resultat: Bilan, avant: Etat, regles: Appareil[]): void {
    const b = resultat.tour === 0 ? { ...resultat, phrase: phraseDuPremierTour(resultat) } : resultat;
    const dernierTour = etat.tour >= (ETAPE === 3 ? NB_TOURS : TOURS_ESSAI);
    afficher('soir', panneauSoir(b, { fin: dernierTour ? (ETAPE === 3 ? 'Voir mes 20 ans' : "Finir l'essai") : null }));
    const reaction = famille.montrer({
      etat: avant, heures: b.choix.appareils, appareils: etat.pilotage ? [] : regles,
      evenement: b.choix.evenement, saison: b.saison, obtenu: b.moralApres, vert: b.passageAuVert,
    });
    annonce.textContent = `${eurosSignes(gainAffiche(b))} en 6 mois. Ton compte est à ${eurosSignes(b.compteApres)}, ${b.compteApres < 0 ? 'dans le rouge' : 'dans le vert'}. ${b.phrase} ${reaction}`;
    void compteur.animer(b.compteApres, 1100);
    if (b.passageAuVert) {
      sons.jouer('vert');
      // le compteur descend au milieu de la scène le temps de la fête
      cadre.classList.add('fete');
      void compteur.celebrer().finally(() => cadre.classList.remove('fete'));
    } else {
      sons.jouer(b.gain >= 0 ? 'gain' : 'perte');
    }
  }

  async function terminer(): Promise<void> {
    if (ETAPE === 2) {
      afficher('fin', panneauFinEssai(etat));
      return;
    }
    const finale = etat;
    const [{ creerEcranFin }, { bonneStrategie, decisionsCles }, { partagerResultat, preparerPartage }] =
      await Promise.all([import('../fin'), import('../strategies'), import('../partage')]);
    const bonne = bonneStrategie(finale.graine).comptes;
    const decisions = decisionsCles(finale.historique, finale.graine);
    void preparerPartage(finale);
    ouvrirPlein((hote) => creerEcranFin(hote, {
      etat: finale, bonne, decisions,
      rejouer: () => { fermerPlein(); nouvelle(); },
      partager: () => { void partagerResultat(finale); },
    }));
  }
  function nouvelle(): void {
    oublierPartie();
    demarrer(nouvelleGraine());
    sons.jouer('matin');
    matin();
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

  // --- commandes ---
  const actions: Record<string, (b: HTMLElement) => void> = {
    jouer: nouvelle,
    reprendre: () => {
      const p = lirePartie();
      if (!p) return nouvelle();
      demarrer(p.graine, p.choix);
      if (etat.tour >= NB_TOURS) void terminer(); else matin();
    },
    calcul: () => void calcul(),
    lancer: () => void journee(),
    passer: () => passer?.(),
    investir: () => afficher('achats', panneauAchats(etat, offres(etat), choix.achat)),
    'valider-achat': matin,
    reponse: (b) => { choix = { ...choix, evenement: b.dataset.id ?? null }; matin(); },
    suivant: () => { tourSuivant(); matin(); },
    memes: () => {
      tourSuivant();
      // une nouveauté demande une réponse : on repasse par le matin
      const dernier = choixJoues[choixJoues.length - 1];
      const refusee = !etat.pilotage && !!dernier && (Object.keys(choix.appareils) as Appareil[]).some((a) => choix.appareils[a] !== dernier.appareils[a]);
      if ((ETAPE === 3 && etat.evenement) || voitureNouvelle() || refusee || etat.tour <= 3) matin();
      else void journee();
    },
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
    sons.jouer('clic');
    if (i.name === 'batterie') choix = { ...choix, batterie: i.value as ModeBatterie };
    else if (i.name === 'achat') choix = { ...choix, achat: (i.value || null) as Achat | null };
    else if (i.name.startsWith('app-')) {
      choix = { ...choix, appareils: { ...choix.appareils, [i.name.slice(4) as Appareil]: i.value as Creneau } };
      annonce.textContent = reagir(i.name.slice(4) as Appareil);
    }
  });
  boutonSon.addEventListener('click', () => { sons.basculer(); majSon(); });

  majSon();
  demarrer(nouvelleGraine());
  afficher('titre', panneauTitre({ reprise: ETAPE === 3 && lirePartie() !== null }), false);
}

function nouvelleGraine(): number {
  const g = Number(new URLSearchParams(location.search).get('graine'));
  return Number.isInteger(g) && g > 0 ? g : 1 + Math.floor(Math.random() * 2 ** 31);
}
