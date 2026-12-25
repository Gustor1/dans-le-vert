// Partage du résultat. Tout se passe sur l'appareil : rien n'est envoyé à un serveur par le jeu.
import type { Etat } from '../moteur/types';
import { dessinerAffiche } from './affiche';
import { ADRESSE, textePartage } from './texte';

export type IssuePartage = 'partage' | 'copie' | 'annule';

/** Attente maximale de l'image dans le geste : iOS refuse un partage demandé trop tard. */
const ATTENTE_IMAGE_MS = 700;

interface Preparation { cle: string; fichier: File | null; promesse: Promise<File | null> }
let preparation: Preparation | null = null;

const cleDe = (e: Etat): string => `${e.foyer}:${e.graine}:${e.tour}:${e.compte}`;

function lancerPreparation(etat: Etat): Preparation {
  const cle = cleDe(etat);
  if (preparation?.cle === cle) return preparation;
  const p: Preparation = { cle, fichier: null, promesse: Promise.resolve(null) };
  p.promesse = dessinerAffiche(etat, ADRESSE.replace('https://', ''))
    .then((image) => {
      p.fichier = new File([image], 'dans-le-vert.png', { type: 'image/png' });
      return p.fichier;
    })
    .catch(() => {
      if (preparation === p) preparation = null; // un prochain appel pourra réessayer
      return null;
    });
  preparation = p;
  return p;
}

/** À appeler dès l'affichage de l'écran de fin, pour que le partage parte aussitôt au toucher. */
export async function preparerPartage(etat: Etat): Promise<void> {
  await lancerPreparation(etat).promesse;
}

/** À appeler directement dans le gestionnaire du bouton, sans `await` avant. */
export async function partagerResultat(etat: Etat): Promise<IssuePartage> {
  const texte = textePartage(etat);
  if (typeof navigator.share !== 'function') return copier(texte);

  const p = lancerPreparation(etat);
  const fichier = p.fichier ?? await Promise.race([
    p.promesse,
    new Promise<null>((ok) => { setTimeout(() => ok(null), ATTENTE_IMAGE_MS); }),
  ]);

  const essais: ShareData[] = [{ text: texte }];
  if (fichier && navigator.canShare?.({ files: [fichier] })) essais.unshift({ files: [fichier], text: texte });
  for (const donnees of essais) {
    try {
      await navigator.share(donnees);
      return 'partage';
    } catch (erreur) {
      if (erreur instanceof DOMException && erreur.name === 'AbortError') return 'annule';
    }
  }
  return copier(texte);
}

async function copier(texte: string): Promise<IssuePartage> {
  try {
    await navigator.clipboard.writeText(texte);
    return 'copie';
  } catch {
    // Presse-papiers refusé : on montre le texte, à copier à la main.
    return window.prompt('Copie ce texte pour partager ton score :', texte.replace('\n', ' ')) === null ? 'annule' : 'copie';
  }
}
