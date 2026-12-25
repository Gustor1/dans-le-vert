import './compteur.css';

export interface Compteur {
  /** Affiche un montant tout de suite, sans mouvement. */
  regler(euros: number): void;
  /** Fait tourner les rouleaux jusqu'au montant. Un nouvel appel reprend là où en est l'affichage. */
  animer(vers: number, dureeMs?: number): Promise<void>;
  /** Vitesse du disque : 0 arrêté, 1 normal, négatif à l'envers (de −4 à 4). */
  vitesse(v: number): void;
  /**
   * Le passage dans le vert (environ 2,5 s), vers le dernier montant demandé.
   * À appeler juste après `animer(montant)`, sans attendre sa fin : la fête reprend
   * le mouvement en cours. Sans effet si ce montant est négatif.
   */
  celebrer(): Promise<void>;
}

const MAX = 99_999;
const NB_ROULEAUX = 5;
const CASES = 12; // 9, 0…9, 0 : une de plus à chaque bout pour les voisins visibles
const TOURS_PAR_SECONDE = 0.55;

const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const entier = (v: number) => (Number.isFinite(v) ? borner(Math.round(v), -MAX, MAX) || 0 : 0);
const sansMouvement = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const freiner = (t: number) => 1 - (1 - t) ** 3;
const adoucir = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

function enMots(euros: number): string {
  const n = String(Math.abs(euros)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const unite = Math.abs(euros) < 2 ? 'euro' : 'euros';
  return `${euros < 0 ? 'moins ' : ''}${n} ${unite}, ${euros < 0 ? 'dans le rouge' : 'dans le vert'}`;
}

const rouleauChiffre = (k: number) =>
  `<span class="compteur-rouleau${k === 3 ? ' compteur-rouleau--millier' : ''}"><span class="compteur-bande compteur-bande--chiffres">${[9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
    .map((c) => `<span class="compteur-case">${c}</span>`)
    .join('')}</span></span>`;

const GABARIT = `
<div class="compteur-cadre" aria-hidden="true">
  <div class="compteur-fenetre">
    <span class="compteur-rouleau compteur-rouleau--signe"><span class="compteur-bande compteur-bande--signe"><span class="compteur-case compteur-case--moins"></span><span class="compteur-case compteur-case--plus"></span></span></span>
    ${[4, 3, 2, 1, 0].map(rouleauChiffre).join('')}
    <span class="compteur-rouleau compteur-rouleau--euro"><span class="compteur-bande"><span class="compteur-case">€</span></span></span>
  </div>
  <div class="compteur-volet"><div class="compteur-plaque">
    <span class="compteur-face compteur-face--rouge">dans le rouge</span>
    <span class="compteur-face compteur-face--vert">dans le vert</span>
  </div></div>
  <div class="compteur-hublot"><span class="compteur-disque-tranche"></span><span class="compteur-disque-plan"><span class="compteur-disque"></span></span></div>
</div>`;

/* ---------- Papiers découpés : géranium et feuilles ---------- */

const petale = (a: string, b: string) =>
  `<path fill="${a}" d="M20 38C9 33 2 22 5 12 7 4 15 2 20 9 25 2 34 4 35 13 37 23 30 33 20 38Z"/><path fill="${b}" d="M20 38C17 29 17 19 20 9 22 19 23 29 20 38Z"/>`;
const feuille = (a: string, b: string) =>
  `<path fill="${a}" d="M20 39C5 31 3 14 20 1 37 14 35 31 20 39Z"/><path fill="${b}" d="M20 39C35 31 37 14 20 1L20 11 26 9 20 17 29 16 20 25 28 26 20 32Z"/>`;
const fleur = (a: string, b: string) =>
  `${[0, 72, 144, 216, 288]
    .map((r) => `<path transform="rotate(${r} 20 20)" fill="${a}" d="M20 21C12 17 11 5 17 3 19 2 20 4 20 5 20 4 22 2 24 3 29 5 28 17 20 21Z"/>`)
    .join('')}<circle cx="20" cy="20" r="4" fill="${b}"/>`;

const DECOUPES: readonly (readonly [dessin: string, taille: number])[] = [
  [petale('#D2502B', '#A93A1B'), 21],
  [feuille('#1E6F4C', '#4E9A5E'), 25],
  [fleur('#D2502B', '#F4B32C'), 33],
  [petale('#F0A58A', '#D2502B'), 18],
  [feuille('#4E9A5E', '#1E6F4C'), 20],
  [petale('#D2502B', '#A93A1B'), 17],
  [fleur('#F0A58A', '#FFF4DC'), 27],
];

export function creerCompteur(hote: HTMLElement): Compteur {
  const racine = document.createElement('div');
  racine.className = 'compteur est-net est-vert';
  racine.setAttribute('role', 'img');
  racine.innerHTML = GABARIT;
  hote.append(racine);

  const cadre = racine.querySelector<HTMLElement>('.compteur-cadre')!;
  const disque = racine.querySelector<HTMLElement>('.compteur-disque')!;
  // du rouleau des unités vers celui des dizaines de milliers
  const bandes = [...racine.querySelectorAll<HTMLElement>('.compteur-bande--chiffres')].reverse();

  let affiche = 0; // valeur montrée, avec décimales pendant le mouvement
  let cible = 0;
  let enCours: { image: number; finir: () => void } | null = null;
  let fete: Promise<void> | null = null;
  let menage: (() => void)[] = [];

  function peindre(valeur: number): void {
    affiche = valeur;
    const x = Math.abs(valeur);
    let retenue = x % 1; // fraction de cran transmise au rouleau suivant
    for (let k = 0; k < NB_ROULEAUX; k++) {
      const chiffre = Math.floor(x / 10 ** k) % 10;
      const position = chiffre + retenue;
      bandes[k].style.transform = `translate3d(0,${(-(position + 1) / CASES) * 100}%,0)`;
      // le rouleau suivant n'avance que pendant le passage de 9 à 0
      if (chiffre !== 9) retenue = 0;
      bandes[k].parentElement!.classList.toggle('est-vide', k > 0 && x < 10 ** k - 0.5);
    }
    racine.classList.toggle('est-vert', valeur >= 0);
  }

  function annoncer(): void {
    racine.setAttribute('aria-label', enMots(cible));
  }

  /** Arrête tout mouvement en cours ; les promesses déjà rendues sont tenues. */
  function interrompre(): void {
    const precedent = enCours;
    enCours = null;
    fete = null;
    if (precedent) cancelAnimationFrame(precedent.image);
    const aFaire = menage;
    menage = [];
    for (const f of aFaire) f();
    precedent?.finir();
  }

  /** Joue `image(ms écoulées)` jusqu'à `duree`, puis tient la promesse. */
  function jouer(duree: number, image: (ms: number) => void): Promise<void> {
    return new Promise((finir) => {
      const mouvement = { image: 0, finir };
      enCours = mouvement;
      let debut = -1;
      const pas = (t: number) => {
        if (enCours !== mouvement) return;
        if (debut < 0) debut = t;
        const ms = Math.min(t - debut, duree);
        image(ms);
        if (enCours !== mouvement) return;
        if (ms < duree) mouvement.image = requestAnimationFrame(pas);
        else interrompre();
      };
      mouvement.image = requestAnimationFrame(pas);
    });
  }

  function regler(euros: number): void {
    interrompre();
    cible = entier(euros);
    racine.classList.add('est-net');
    peindre(cible);
    annoncer();
    void racine.offsetWidth; // applique l'état net avant de rendre les transitions
    racine.classList.remove('est-net');
  }

  function animer(vers: number, dureeMs = 900): Promise<void> {
    const but = entier(vers);
    if (sansMouvement() || !(dureeMs > 0) || but === affiche) {
      regler(but);
      return Promise.resolve();
    }
    interrompre();
    cible = but;
    annoncer();
    const depart = affiche;
    return jouer(dureeMs, (ms) => peindre(ms >= dureeMs ? but : depart + (but - depart) * freiner(ms / dureeMs)));
  }

  function celebrer(): Promise<void> {
    if (fete) return fete;
    if (cible < 0) return Promise.resolve();
    const but = cible;

    if (sansMouvement()) {
      regler(but);
      racine.classList.add('est-fete-calme');
      return new Promise((finir) => {
        const fin = setTimeout(() => {
          menage = menage.filter((f) => f !== retirer);
          retirer();
        }, 1200);
        const retirer = () => {
          clearTimeout(fin);
          racine.classList.remove('est-fete-calme');
          fete = null;
          finir();
        };
        menage.push(retirer);
        fete = null;
      });
    }

    interrompre();
    const depart = affiche;
    // 0 à 500 ms : on arrive juste sous zéro ; puis ralenti ; à 1100 ms, zéro.
    const SEUIL = 500;
    const ZERO = 1100;
    const ARRIVEE = 2000;
    const FIN = 2600;
    const SOUS_ZERO = -4;
    let jailli = false;

    const promesse = jouer(FIN, (ms) => {
      if (ms < SEUIL) peindre(depart + (SOUS_ZERO - depart) * freiner(ms / SEUIL));
      else if (ms < ZERO) peindre(Math.min(-0.001, SOUS_ZERO * (1 - (ms - SEUIL) / (ZERO - SEUIL))));
      else if (ms < ARRIVEE) peindre(but * adoucir((ms - ZERO) / (ARRIVEE - ZERO)));
      else if (affiche !== but) peindre(but);
      if (ms >= ZERO && !jailli) {
        jailli = true;
        jaillir();
      }
    });
    fete = promesse;
    return promesse;
  }

  /** Claquement du volet, anneau de lumière et papiers découpés. */
  function jaillir(): void {
    const u = racine.clientWidth / 260;
    const fond = document.createElement('div');
    const devant = document.createElement('div');
    fond.className = 'compteur-fete compteur-fete--fond';
    devant.className = 'compteur-fete compteur-fete--devant';
    fond.setAttribute('aria-hidden', 'true');
    devant.setAttribute('aria-hidden', 'true');

    const animations: Animation[] = [];
    // le cadre encaisse quand le volet bute, une fois retourné
    animations.push(
      cadre.animate(
        [
          { transform: 'none' },
          { transform: `translateY(${3 * u}px) rotate(-0.7deg)`, offset: 0.2 },
          { transform: `translateY(${-2 * u}px) rotate(0.5deg)`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: 340, delay: 230, easing: 'ease-out' },
      ),
    );

    for (const [classe, delai] of [['compteur-anneau compteur-anneau--clair', 200], ['compteur-anneau', 290]] as const) {
      const anneau = document.createElement('span');
      anneau.className = classe;
      fond.append(anneau);
      animations.push(
        anneau.animate(
          [
            { transform: 'scale(0.62)', opacity: 0 },
            { transform: 'scale(0.9)', opacity: 1, offset: 0.2 },
            { transform: 'scale(1.2)', opacity: 0.85, offset: 0.6 },
            { transform: 'scale(1.4)', opacity: 0 },
          ],
          { duration: 800, delay: delai, easing: 'cubic-bezier(0.15, 0.7, 0.4, 1)' },
        ),
      );
    }

    const NB = 26;
    for (let i = 0; i < NB; i++) {
      const [dessin, taille] = DECOUPES[i % DECOUPES.length];
      // répartition régulière en éventail, avec un peu de désordre stable
      const hasard = (n: number) => (Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
      const angle = Math.PI * (1.06 - (1.12 * (i + 0.5)) / NB) + hasard(1) * 0.12;
      const elan = (i % 2 ? 0.62 : 0.98) + 0.32 * Math.abs(hasard(2));
      const x0 = Math.cos(angle) * 96;
      const y0 = -Math.sin(angle) * 22;
      const x1 = Math.cos(angle) * 158 * elan;
      const y1 = -Math.sin(angle) * 104 * elan - 8;
      const x2 = x1 * 1.06 + hasard(3) * 12;
      const y2 = y1 + 72 + 26 * Math.abs(hasard(4));
      const tour = hasard(5) * 200;
      const pose = (x: number, y: number, r: number, s: number) =>
        `translate(${x * u}px, ${y * u}px) rotate(${r}deg) scale(${s})`;

      const piece = document.createElement('span');
      piece.className = 'compteur-decoupe';
      piece.style.cssText = `left:50%;top:50%;width:${taille * u}px;height:${taille * u}px;margin:${(-taille * u) / 2}px`;
      piece.innerHTML = `<svg viewBox="0 0 40 40" width="100%" height="100%">${dessin}</svg>`;
      (i % 4 === 1 ? devant : fond).append(piece);
      animations.push(
        piece.animate(
          [
            { transform: pose(x0, y0, tour * 0.2, 0.3), opacity: 0, easing: 'linear' },
            { transform: pose(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2, tour * 0.35, 0.7), opacity: 1, offset: 0.05, easing: 'cubic-bezier(0.1, 0.75, 0.35, 1)' },
            { transform: pose(x1, y1, tour, 1), opacity: 1, offset: 0.42, easing: 'cubic-bezier(0.45, 0, 0.8, 0.7)' },
            { transform: pose((x1 + x2) / 2 + 7, (y1 + y2) / 2, tour + 45, 1), opacity: 1, offset: 0.76, easing: 'linear' },
            { transform: pose(x2, y2, tour + 85, 0.9), opacity: 0 },
          ],
          { duration: 1150, delay: 200 + 50 * Math.abs(hasard(6)) },
        ),
      );
    }

    racine.append(fond, devant);
    menage.push(() => {
      for (const a of animations) a.cancel();
      fond.remove();
      devant.remove();
    });
  }

  /* ---------- Disque : prend et perd sa vitesse avec de l'inertie ---------- */

  let voulue = 0;
  let reelle = 0;
  let angle = 200;
  let imageDisque = 0;
  let dernier = 0;
  let vuDansLaPage = false;

  function tourner(t: number): void {
    const dt = Math.min(0.05, Math.max(0, (t - dernier) / 1000));
    dernier = t;
    reelle += (voulue - reelle) * (1 - Math.exp(-dt * 5));
    if (voulue === 0 && Math.abs(reelle) < 0.01) reelle = 0;
    angle = (angle + reelle * TOURS_PAR_SECONDE * 360 * dt) % 360;
    disque.style.transform = `rotate(${angle}deg)`;
    vuDansLaPage ||= racine.isConnected;
    // compteur retiré de la page : on ne laisse pas de boucle derrière soi
    const retire = vuDansLaPage && !racine.isConnected;
    imageDisque = !retire && (reelle !== 0 || voulue !== 0) ? requestAnimationFrame(tourner) : 0;
  }

  function vitesse(v: number): void {
    voulue = Number.isFinite(v) && !sansMouvement() ? borner(v, -4, 4) : 0;
    if (sansMouvement()) reelle = 0;
    if (!imageDisque && voulue !== 0) {
      dernier = performance.now();
      imageDisque = requestAnimationFrame(tourner);
    }
  }

  disque.style.transform = `rotate(${angle}deg)`;
  regler(0);
  return { regler, animer, vitesse, celebrer };
}
