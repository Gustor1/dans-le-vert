// Enchaîne les écrans : titre, matin, journée, soir, fin. Aucun calcul d'énergie ici.
import { FOYERS, LISTE_FOYERS, NB_TOURS, accepter, choixParDefaut, jouer, nouvellePartie, offres, saisonDuTour } from '../moteur';
import type { Achat, Appareil, Bilan, Choix, Etat, FluxPeriode, FoyerId, ModeBatterie } from '../moteur/types';
import { creerScene } from '../scene';
import { sons } from '../son';
import { creerCompteur } from './compteur';
import { creerFamille } from './famille';
import { cetteSaison, deA, eurosSignes, gainAffiche, kwh, liste, nomSaison, phraseDuPremierTour } from './format';
import { panneauAchats, panneauEvenement, panneauFoyers, panneauJournee, panneauMatin, panneauSoir, panneauTitre, type ReglagesMatin } from './panneaux';
import { pictos } from './pictos';
import { creerRuban } from './ruban';
import { ecrirePartie, lirePartie, oublierPartie } from './sauvegarde';

const DUREE_JOURNEE = 4000;
/** Une nouveauté par tour. La voiture, elle, arrive quand le moteur le décide. */
const TOUR_BALLON = 1, TOUR_BATTERIE = 2, TOUR_INVESTIR = 3;
type Phase = 'titre' | 'foyer' | 'evenement' | 'matin' | 'achats' | 'journee' | 'soir';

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
  /** dernier appareil touché : la ligne d'aide parle de lui */
  let touche: Appareil | null = null;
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
  function demarrer(graine: number, foyer: FoyerId, dejaJoues: Choix[] = []): void {
    etat = nouvellePartie(graine, foyer);
    choixJoues = [];
    tourVoiture = null;
    touche = null;
    for (const c of dejaJoues) {
      avancer(jouer(etat, c).etat);
      choixJoues.push(c);
    }
    choix = repris();
    compteur.regler(etat.compte);
    maison();
    decor();
  }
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
      appareils: accepter(etat, appareils),
      batterie: anDernier && etat.tour - 2 >= TOUR_BATTERIE ? anDernier.batterie : dernier.batterie,
      achat: null, evenement: null,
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
      afficher('evenement', panneauEvenement(etat, etat.evenement));
      return;
    }
    const offre = offres(etat).find((o) => o.achat === choix.achat) ?? null;
    const r = reglages();
    afficher('matin', panneauMatin(etat, choix, r, offre));
    const place = corps.querySelector<HTMLElement>('.ruban-place');
    if (place) creerRuban(place, {
      etat, saison: saisonDuTour(etat.tour), appareils: r.appareils, heures: choix.appareils,
      touche: etat.tour === 0 ? null : voitureNouvelle() ? 'voiture' : etat.tour === TOUR_BALLON ? 'ballon' : (touche ?? 'machine'),
      bouger: (a, h) => {
        touche = a;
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
  let reaction = '';
  /** La famille réagit aux choix du matin, avant même de lancer la journée. */
  function reagir(a: Appareil | null = null): string {
    return famille.montrer({
      etat, heures: choix.appareils, appareils: etat.pilotage ? [] : reglages().appareils,
      evenement: choix.evenement, saison: saisonDuTour(etat.tour), touche: a,
    });
  }

  function reglages(): ReglagesMatin {
    const { tour } = etat;
    return {
      appareils: tour < TOUR_BALLON ? ['machine'] : etat.voiture ? ['machine', 'ballon', 'voiture'] : ['machine', 'ballon'],
      batterie: tour >= TOUR_BATTERIE,
      investir: tour >= TOUR_INVESTIR,
      automatique: etat.pilotage,
      bulle: bulle(),
    };
  }
  function bulle(): string | null {
    const f = FOYERS[etat.foyer];
    switch (etat.tour) {
      case 0: return `En heures creuses, le courant est moins cher. Quand lancer la machine de ${f.gens.length > 2 ? 'la famille' : liste(f.gens)} ?`;
      case TOUR_BALLON: return JSON.stringify(f.heuresCreuses.ete) === JSON.stringify(f.heuresCreuses.hiver)
        ? 'Voici le chauffe-eau. Une fois chaud, il sert matin et soir.'
        : 'L\'hiver, les heures creuses changent de place. Et voici le chauffe-eau.';
      case TOUR_BATTERIE: return 'Voici ta petite batterie, pour le soleil en trop.';
      case TOUR_INVESTIR: return 'Tu peux investir. Chaque achat te replonge dans le rouge.';
      default: return voitureNouvelle() && !etat.pilotage
        ? `La voiture électrique est là. ${f.porteParole.voiture} part avec ${f.voitureAbsente.map((p) => deA(p.debut, p.fin)).join(' et ')}.` : null;
    }
  }
  const voitureNouvelle = (): boolean => etat.voiture && etat.tour === tourVoiture;

  /** Prépare le tour suivant : décor du matin et réglages repris. */
  function tourSuivant(): void {
    choix = repris();
    maison(true); // une voiture a pu arriver
    decor();
    sons.jouer('matin');
  }

  async function journee(): Promise<void> {
    const voitureAvant = etat.voiture;
    const avant = etat;
    const regles = reglages().appareils;
    const { etat: apres, bilan } = jouer(etat, choix);
    choixJoues.push(choix);
    avancer(apres);
    ecrirePartie({ foyer: etat.foyer, graine: etat.graine, choix: choixJoues });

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
    afficher('soir', panneauSoir(b, { fin: etat.tour >= NB_TOURS ? 'Voir mes 20 ans' : null }));
    const dit = famille.montrer({
      etat: avant, heures: b.heures, appareils: etat.pilotage ? [] : regles,
      evenement: b.choix.evenement, saison: b.saison, obtenu: b.moralApres, vert: b.passageAuVert, bilan: b,
    });
    annonce.textContent = `${eurosSignes(gainAffiche(b))} ${cetteSaison(b.saison)}. Ton compte est à ${eurosSignes(b.compteApres)}, ${b.compteApres < 0 ? 'dans le rouge' : 'dans le vert'}. ${b.phrase} ${dit}`;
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
    const finale = etat;
    const [{ creerEcranFin, ecranAttente }, { bonneStrategie, decisionsCles }, { partagerResultat, preparerPartage }] =
      await Promise.all([import('../fin'), import('../strategies'), import('../partage')]);
    ouvrirPlein(() => undefined);
    await ecranAttente(plein);
    const bonne = bonneStrategie(finale.graine, finale.foyer).comptes;
    const decisions = decisionsCles(finale.historique, finale.graine, finale.foyer);
    void preparerPartage(finale);
    creerEcranFin(plein, {
      etat: finale, bonne, decisions,
      rejouer: () => { oublierPartie(); fermerPlein(); choisirFoyer(); },
      partager: () => partagerResultat(finale),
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

  // --- commandes ---
  const actions: Record<string, (b: HTMLElement) => void> = {
    jouer: choisirFoyer,
    foyer: (b) => { if (b.dataset.id && b.dataset.id in FOYERS) commencer(b.dataset.id as FoyerId); },
    reprendre: () => {
      const p = lirePartie()?.partie;
      if (!p) return choisirFoyer();
      demarrer(p.graine, p.foyer, p.choix);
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
      const modele = choixJoues.at(-2);
      const corrige = !etat.pilotage && !!modele && reglages().appareils.some((a) => choix.appareils[a] !== modele.appareils[a]);
      if (etat.evenement || voitureNouvelle() || corrige || etat.tour <= TOUR_INVESTIR) matin();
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
    if (i.name === 'batterie') choix = { ...choix, batterie: i.value as ModeBatterie };
    else if (i.name === 'achat') choix = { ...choix, achat: (i.value || null) as Achat | null };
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
}

function nouvelleGraine(): number {
  const g = Number(new URLSearchParams(location.search).get('graine'));
  return Number.isInteger(g) && g > 0 ? g : 1 + Math.floor(Math.random() * 2 ** 31);
}
