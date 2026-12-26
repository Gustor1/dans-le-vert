// Lance le calcul des repères dès le début de la partie, dans un autre fil : à la fin, il est prêt.
import type { Reperes } from '../strategies/reperes';
import type { FoyerId } from '../moteur/types';

let encours: { cle: string; resultat: Promise<Reperes>; arreter: () => void } | null = null;

const surPlace = async (graine: number, foyer: FoyerId): Promise<Reperes> => (await import('../strategies/reperes')).calculerReperes(graine, foyer);

export function preparerReperes(graine: number, foyer: FoyerId): Promise<Reperes> {
  const cle = `${graine} ${foyer}`;
  if (encours?.cle === cle) return encours.resultat;
  encours?.arreter();
  let fil: Worker | null = null;
  const resultat = new Promise<Reperes>((ok, non) => {
    fil = new Worker(new URL('../strategies/calcul.worker.ts', import.meta.url), { type: 'module' });
    fil.onmessage = (m: MessageEvent<Reperes>) => { ok(m.data); fil?.terminate(); };
    fil.onerror = non;
    fil.postMessage({ graine, foyer });
  }).catch(() => { fil?.terminate(); return surPlace(graine, foyer); }); // vieux navigateur : on calcule à la fin, sur place
  encours = { cle, resultat, arreter: () => fil?.terminate() };
  return resultat;
}
