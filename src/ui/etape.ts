/** 2 : essai de deux tours, sans achat ni événement. 3 : partie entière. */
const ETAPE_LIVREE: 2 | 3 = 2;

/** En développement seulement, ?etape=3 permet d'essayer la partie entière. */
function etapeActive(): 2 | 3 {
  if (import.meta.env.DEV) {
    const e = new URLSearchParams(location.search).get('etape');
    if (e === '2') return 2;
    if (e === '3') return 3;
  }
  return ETAPE_LIVREE;
}

export const ETAPE: 2 | 3 = etapeActive();
export const TOURS_ESSAI = 2;
