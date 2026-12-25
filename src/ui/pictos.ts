// Pictos maison : aplats et trait d'encre, dessinés pour une grille de 48.
const E = '#2A2A3C', CR = '#FFF4DC', SO = '#F4B32C', TU = '#D2502B', SA = '#1E6F4C', CI = '#9CCFD0', NU = '#26355C', RO = '#F0A58A';
const svg = (corps: string): string =>
  `<svg class="picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="${E}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${corps}</svg>`;
const rayons = (cx: number, cy: number, r1: number, r2: number, n = 8, de = 0, tour = 360): string =>
  Array.from({ length: n }, (_, i) => {
    const a = ((de + (i * tour) / (tour === 360 ? n : n - 1)) * Math.PI) / 180;
    const f = (v: number): string => v.toFixed(1);
    return `M${f(cx + Math.cos(a) * r1)} ${f(cy + Math.sin(a) * r1)}L${f(cx + Math.cos(a) * r2)} ${f(cy + Math.sin(a) * r2)}`;
  }).join('');
const pile = (x: number, y: number, plein: number): string =>
  `<path d="M${x + 5} ${y}h8v-4h-8z" fill="${CR}"/><rect x="${x}" y="${y}" width="18" height="28" rx="3" fill="${CR}"/><path d="M${x + 3.6} ${y + 24.4 - plein}h10.8v${plein}H${x + 3.6}z" fill="${SA}" stroke="none"/>`;
const pylone = (x: number): string =>
  `<path d="M${x} 42 ${x + 7} 8l7 34M${x + 1.5} 34h11M${x + 3.4} 25h7.2M${x - 3} 16h20M${x - 3} 16v4M${x + 17} 16v4M${x + 1.5} 34l9.1-9M${x + 12.5} 34l-9.1-9" stroke="${NU}"/>`;
const maison = (x: number, y: number): string =>
  `<path d="M${x + 3} ${y + 11}h18v15H${x + 3}z" fill="${CR}"/><path d="M${x} ${y + 12} ${x + 12} ${y}l12 12z" fill="${TU}"/><path d="M${x + 9} ${y + 26}v-8h6v8" fill="${SO}"/>`;

export const pictos = {
  machine: svg(`<rect x="8" y="5" width="32" height="38" rx="3" fill="${CR}"/><path d="M8 14h32"/><circle cx="24" cy="28" r="9.5" fill="${CI}"/><path d="M15.5 30q4.500-4 8.500 0t8.500 0" stroke="${NU}"/><path d="M13 9.600h7M34 9.600h.1"/>`),
  ballon: svg(`<path d="M12 11q0-6 12-6t12 6v24q0 6-12 6t-12-6z" fill="${CR}"/><path d="M12.500 28q5-4 11.500 0t11.500 0v7q0 5-11.500 5t-11.500-5z" fill="${RO}" stroke="none"/><path d="M12 11q0-6 12-6t12 6v24q0 6-12 6t-12-6zM18 41v4M30 41v4"/><path d="M24 12q-5 6-5 9a5 5 0 0 0 10 0q0-3-5-9z" fill="${TU}"/>`),
  voiture: svg(`<path d="M5 33v-8l6-2 5-9h15l7 9 5 3v7z" fill="${SA}"/><path d="M15 23l3.500-6H23v6zM27 23v-6h3l4.500 6z" fill="${CI}"/><circle cx="14" cy="34" r="5" fill="${CR}"/><circle cx="34" cy="34" r="5" fill="${CR}"/>`),
  matin: svg(`<path d="${rayons(24, 32, 15, 20, 5, 200, 140)}" stroke="${E}"/><path d="M13 34a11 11 0 0 1 22 0z" fill="${SO}"/><path d="M4 34h40v8H4z" fill="${SA}"/>`),
  midi: svg(`<path d="${rayons(24, 24, 15, 20)}"/><circle cx="24" cy="24" r="10.500" fill="${SO}"/>`),
  soir: svg(`<path d="M30 7a17 17 0 1 0 11 25A15 15 0 0 1 30 7z" fill="${CR}"/><path d="M39 10v7M35.500 13.500h7M12 7v4M10 9h4" stroke="${CR}"/>`),
  soleil: svg(`<path d="${rayons(24, 24, 16, 21)}"/><circle cx="24" cy="24" r="11" fill="${SO}"/>`),
  nuages: svg(`<path d="${rayons(31, 17, 12, 16)}"/><circle cx="31" cy="17" r="8.500" fill="${SO}"/><path d="M12 39a8 8 0 0 1 0-16 10 10 0 0 1 19-1 8.500 8.500 0 0 1 4 17z" fill="${CR}"/>`),
  gris: svg(`<path d="M18 27a7 7 0 0 1 1-14 9 9 0 0 1 17 0 7 7 0 0 1 1 14z" fill="${CI}"/><path d="M12 40a8 8 0 0 1 0-16 10 10 0 0 1 19-1 8.500 8.500 0 0 1 4 17z" fill="${CR}"/>`),
  garder: svg(`${pile(7, 14, 20)}<path d="M37 10a10 10 0 1 0 6.500 15A9 9 0 0 1 37 10z" fill="${SO}"/>`),
  utiliser: svg(`${pile(3, 14, 12)}<path d="M24 28h2"/>${maison(23, 14)}`),
  vendre: svg(`${pylone(29)}<path d="M4 27h15M13 20l7 7-7 7" stroke="${TU}" stroke-width="4"/>`),
  utilisee: svg(`<path d="${rayons(36, 11, 8, 11)}"/><circle cx="36" cy="11" r="5.500" fill="${SO}"/><path d="M8 24h24v19H8z" fill="${CR}"/><path d="M4 25 20 9l16 16z" fill="${TU}"/><path d="M16 43V32h8v11" fill="${SO}"/>`),
  stockee: svg(`<path d="M19 9h10V5H19z" fill="${CR}"/><rect x="12" y="9" width="24" height="34" rx="4" fill="${CR}"/><path d="M16 24h16v15H16z" fill="${SA}" stroke="none"/><path d="M26 15l-7 11h10l-7 11" stroke="${E}"/>`),
  vendue: svg(`${pylone(28)}<path d="M4 26h14M12 19l7 7-7 7" stroke="${E}" stroke-width="8"/><path d="M4 26h14M12 19l7 7-7 7" stroke="${RO}" stroke-width="3.600"/>`),
  achetee: svg(`${pylone(6)}<path d="M26 26h14M34 19l7 7-7 7" stroke="${E}" stroke-width="8"/><path d="M26 26h14M34 19l7 7-7 7" stroke="${CI}" stroke-width="3.600"/>`),
  panneau: svg(`<path d="M11 9h26l7 24H4z" fill="${NU}"/><path d="M20 9l-3 24M28 9l3 24M8.500 17h31M6.500 25h35" stroke="${CI}" stroke-width="1.800"/><path d="M24 33v8M16 42h16"/>`),
  batterie: svg(`<path d="M19 9h10V5H19z" fill="${CR}"/><rect x="12" y="9" width="24" height="34" rx="4" fill="${CR}"/><path d="M16 20h16v19H16z" fill="${SA}" stroke="none"/><path d="M24 15v8M20 19h8" />`),
  pilotage: svg(`<circle cx="24" cy="24" r="18" fill="${CR}"/><path d="M24 12v4M36 24h-4M24 36v-4M12 24h4"/><path d="M24 24l7-8" stroke="${TU}" stroke-width="4"/><circle cx="24" cy="24" r="3" fill="${E}"/>`),
  rien: svg(`<path d="M8 20h32v20H8z" fill="${RO}"/><path d="M8 20l6-9h20l6 9M20 29h8" />`),
  alerte: svg(`<path d="M24 6 44 41H4z" fill="${SO}"/><path d="M24 19v10M24 35v.1" stroke-width="4"/>`),
  sonCoupe: svg(`<path d="M8 19h8l10-9v28l-10-9H8z" fill="${CR}"/><path d="M33 19l10 10M43 19 33 29"/>`),
  sonActif: svg(`<path d="M8 19h8l10-9v28l-10-9H8z" fill="${SO}"/><path d="M32 18q4 6 0 12M38 13q7 11 0 22"/>`),
} as const;
export type NomPicto = keyof typeof pictos;
