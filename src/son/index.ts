// Sons du jeu : coupés par défaut, contexte audio créé seulement dans un geste (exigé par iOS Safari).
import { recettes, type NomSon } from './timbres';

export type { NomSon } from './timbres';

const CLE = 'dans-le-vert:son';
const VOLUME = 0.5;
/** Au-delà, un son qui attendait le réveil du contexte n'a plus de sens. */
const RETARD_MAX_MS = 300;

let ctx: AudioContext | null = null;
let sortie: GainNode | null = null;
/** Piste du tic-tac, pour l'arrêter si la journée est passée. */
let journee: GainNode | null = null;
let actif = lireChoix();

function lireChoix(): boolean {
  try {
    return localStorage.getItem(CLE) === '1';
  } catch {
    return false;
  }
}

function garderChoix(): void {
  try {
    localStorage.setItem(CLE, actif ? '1' : '0');
  } catch {
    // Navigation privée ou stockage refusé : le choix vaut pour cette visite.
  }
}

/** Un vieux Safari peut lever une erreur ou ne rien renvoyer au lieu d'une promesse. */
async function regler(ordre: 'resume' | 'suspend'): Promise<void> {
  try {
    await ctx?.[ordre]();
  } catch {
    // Refusé hors d'un geste, ou contexte fermé : le prochain toucher réessaiera.
  }
}

/** À n'appeler que dans un geste de l'utilisateur. */
function reveiller(): void {
  if (!actif) return;
  if (ctx?.state === 'closed') ctx = sortie = journee = null;
  try {
    if (!ctx) {
      const Contexte = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Contexte) return;
      ctx = new Contexte();
      const limiteur = ctx.createDynamicsCompressor();
      limiteur.threshold.value = -14;
      limiteur.ratio.value = 6;
      sortie = ctx.createGain();
      sortie.gain.value = VOLUME;
      sortie.connect(limiteur).connect(ctx.destination);
    }
    // 'suspended', ou 'interrupted' sur iOS après un appel ou un verrouillage.
    if (ctx.state !== 'running') void regler('resume');
  } catch {
    ctx = null; // Pas de son : le jeu continue sans.
    sortie = null;
  }
}

function couperJournee(): void {
  if (!ctx || !journee) return;
  const piste = journee;
  journee = null;
  piste.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  setTimeout(() => piste.disconnect(), 200);
}

function lancer(nom: NomSon): void {
  if (!ctx || !sortie || !actif) return;
  // Le clic peut se superposer ; tout autre son marque la fin de la journée.
  if (nom !== 'clic') couperJournee();
  const piste = ctx.createGain();
  piste.connect(sortie);
  const duree = recettes[nom](ctx, piste, ctx.currentTime + 0.01);
  if (nom === 'journee') journee = piste;
  setTimeout(() => {
    piste.disconnect();
    if (journee === piste) journee = null;
  }, (duree + 0.5) * 1000);
}

export const sons = {
  get actif(): boolean {
    return actif;
  },

  /** À appeler dans le gestionnaire du bouton. Renvoie le nouvel état. */
  basculer(): boolean {
    actif = !actif;
    garderChoix();
    if (actif) {
      reveiller();
      sons.jouer('clic');
    } else {
      couperJournee();
      void regler('suspend');
    }
    return actif;
  },

  /** Sans effet si le son est coupé ou si aucun geste n'a encore eu lieu. */
  jouer(nom: NomSon): void {
    if (!actif || !ctx) return;
    try {
      if (ctx.state === 'running') {
        lancer(nom);
        return;
      }
      const demande = performance.now();
      void regler('resume').then(() => {
        if (ctx?.state === 'running' && performance.now() - demande < RETARD_MAX_MS) lancer(nom);
      }).catch(() => undefined);
    } catch {
      // Un son qui échoue ne doit jamais bloquer un tour.
    }
  },

  /** Coupe le tic-tac, par exemple quand le joueur passe la journée. */
  arreter(): void {
    couperJournee();
  },
};

if (typeof document !== 'undefined') {
  // En capture, pour que le contexte existe avant les gestionnaires du jeu.
  // iOS peut aussi interrompre le contexte (appel, verrouillage) : le geste suivant le réveille.
  for (const geste of ['touchend', 'click', 'keydown']) {
    document.addEventListener(geste, reveiller, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void regler('suspend');
    else if (actif) void regler('resume');
  });
}
