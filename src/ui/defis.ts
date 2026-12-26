// Les trois défis : la même liste sur le panneau du début, dans « Le point » et à la fin.
import './defis.css';
import type { Defi } from '../moteur';
import { txt } from './format';

/** Un soleil par défi : plein s'il est réussi, vide sinon. */
export const soleilDefi = (plein: boolean): string => `<svg class="defi-soleil${plein ? ' defi-plein' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4M4.600 4.600l2.800 2.800M16.600 16.600l2.800 2.800M19.400 4.600l-2.800 2.800M7.400 16.600l-2.800 2.800"/><circle cx="12" cy="12" r="5"/></svg>`;
export const compteDefis = (n: number): string => (n === 0 ? 'aucun défi réussi' : `${n} défi${n > 1 ? 's' : ''} sur 3`);

export function listeDefis(defis: Defi[], avance: boolean): string {
  return `<ul class="defis">${defis.map((d) => `
    <li data-etat="${d.etat}">${soleilDefi(d.etat === 'gagne')}<div><b>${txt(d.titre)}</b>${avance
      ? `<small>${txt(d.avance)}${d.etat === 'gagne' ? ' : <strong>réussi</strong>' : d.etat === 'perdu' ? ' : <strong>raté</strong>' : ''}</small>
      ${d.etat === 'encours' ? `<span class="defi-jauge" aria-hidden="true"><i style="width:${Math.round(100 * d.part)}%"></i></span>` : ''}` : ''}</div></li>`).join('')}</ul>`;
}
