// Les cinq circulations d'énergie : un tracé, une couleur et une forme chacune.
import type { FluxPeriode } from '../moteur/types';
import { centrePanneaux, jauge } from './maison';

export type NomFlux = 'panneauxVersMaison' | 'panneauxVersBatterie' | 'panneauxVersReseau' | 'batterieVersMaison' | 'reseauVersMaison';
export const NOMS: NomFlux[] = ['panneauxVersMaison', 'panneauxVersBatterie', 'panneauxVersReseau', 'batterieVersMaison', 'reseauVersMaison'];

/** Couleur et dessin (viewBox 0 0 16 16) de chaque flux ; réutilisable pour une légende. */
export const FORMES: Record<NomFlux, { couleur: string; dessin: string; oriente: boolean }> = {
  panneauxVersMaison: { couleur: '#F4B32C', oriente: true, dessin: '<path fill="#F4B32C" stroke="#2A2A3C" stroke-width="1.5" stroke-linejoin="round" d="M1 8C5 6.500 7 3 10.500 3A5 5 0 0 1 10.500 13C7 13 5 9.500 1 8Z"/><circle cx="11.300" cy="6.700" r="1.300" fill="#FFF4DC"/>' },
  panneauxVersBatterie: { couleur: '#A8CF45', oriente: false, dessin: '<path fill="#A8CF45" stroke="#2A2A3C" stroke-width="1.500" stroke-linejoin="round" d="M8 1.500L14.500 8L8 14.500L1.500 8Z"/><path stroke="#2A2A3C" stroke-width="1.600" d="M8 5.300V10.700M5.300 8H10.700"/>' },
  panneauxVersReseau: { couleur: '#F0A58A', oriente: false, dessin: '<circle cx="8" cy="8" r="6.300" fill="#F58F86" stroke="#2A2A3C" stroke-width="1.500"/><path fill="none" stroke="#2A2A3C" stroke-width="1.500" d="M10.800 5.800A3.200 3.200 0 1 0 10.800 10.200M4.300 7.200H8.500M4.300 9H8.500"/>' },
  batterieVersMaison: { couleur: '#1E6F4C', oriente: false, dessin: '<path fill="#1E6F4C" stroke="#FFF4DC" stroke-width="1.500" stroke-linejoin="round" d="M4 4H6V2H10V4H12V14.500H4Z"/><path fill="#A8CF45" d="M5.800 8H10.200V12.700H5.800Z"/>' },
  reseauVersMaison: { couleur: '#26355C', oriente: false, dessin: '<path fill="#2F4C9C" stroke="#FFF4DC" stroke-width="1.100" stroke-linejoin="round" d="M9.500 .8L1.600 9.600H6L4.600 15.400L14.600 6.600H9.800L12.200 .8Z"/>' },
};

export function trace(nom: NomFlux, panneaux: number, batterie: number): string {
  const p = centrePanneaux(panneaux);
  const j = jauge(batterie);
  const bx = j.x + j.l / 2, by = j.y;
  switch (nom) {
    case 'panneauxVersMaison': return `M${p.x} ${p.y}C${p.x + 26} ${p.y + 40} 160 226 154 288`;
    case 'panneauxVersBatterie': return `M${p.x} ${p.y}C${p.x + 50} ${p.y - 34} 318 176 ${bx} ${by}`;
    case 'panneauxVersReseau': return `M${p.x} ${p.y}C${p.x + 40} ${p.y - 100} 318 74 362 172`;
    case 'batterieVersMaison': return `M${bx} ${by + j.h / 2}C${bx - 8} 366 262 368 247 286`;
    case 'reseauVersMaison': return 'M350 180Q318 224 291 238C262 252 212 262 204 306';
  }
}

export interface Volee { nom: NomFlux; debut: number; nombre: number; pas: number }

/** Le débit suit les kWh : même échelle pour toute la journée, zéro kWh = aucune goutte. */
export function preparerVolees(flux: FluxPeriode[], bornes: number[], trajet: number): Volee[] {
  let max = 0;
  for (const f of flux) for (const nom of NOMS) max = Math.max(max, f[nom]);
  const parKwh = max > 0 ? Math.min(4, 13 / max) : 0;
  const volees: Volee[] = [];
  flux.forEach((f, i) => {
    const t0 = bornes[i]!, t1 = bornes[i + 1]!;
    const fenetre = t1 - t0 - trajet * (i === flux.length - 1 ? 1.08 : 0.55);
    NOMS.forEach((nom, k) => {
      if (f[nom] < 0.005) return;
      const nombre = Math.max(1, Math.round(f[nom] * parKwh));
      const pas = fenetre / nombre;
      volees.push({ nom, debut: t0 + pas * (0.2 + 0.15 * k) * (nombre > 1 ? 1 : 0.4), nombre, pas });
    });
  });
  return volees;
}
