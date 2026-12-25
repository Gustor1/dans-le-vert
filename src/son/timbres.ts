// Les sons du jeu, tous synthétisés. Chaque recette programme ses notes à partir de `t` et renvoie sa durée (s).
export type NomSon = 'clic' | 'matin' | 'journee' | 'gain' | 'perte' | 'achat' | 'vert';

type Recette = (c: BaseAudioContext, s: AudioNode, t: number) => number;

/** Une composante qui s'éteint doucement, avec une attaque assez longue pour ne pas claquer. */
function onde(
  c: BaseAudioContext, s: AudioNode, t: number,
  o: { f: number; vers?: number; duree: number; vol: number; forme?: OscillatorType; attaque?: number },
): void {
  const osc = c.createOscillator();
  const g = c.createGain();
  const attaque = o.attaque ?? 0.004;
  osc.type = o.forme ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.vers) osc.frequency.exponentialRampToValueAtTime(o.vers, t + o.duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.vol, t + attaque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(o.duree, attaque + 0.01));
  osc.connect(g).connect(s);
  osc.start(t);
  osc.stop(t + o.duree + 0.05);
}

const bruits = new WeakMap<BaseAudioContext, AudioBuffer>();
function souffle(c: BaseAudioContext, s: AudioNode, t: number, f: number, duree: number, vol: number): void {
  let tampon = bruits.get(c);
  if (!tampon) {
    tampon = c.createBuffer(1, Math.ceil(c.sampleRate * 0.25), c.sampleRate);
    const d = tampon.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    bruits.set(c, tampon);
  }
  const src = c.createBufferSource();
  const filtre = c.createBiquadFilter();
  const g = c.createGain();
  src.buffer = tampon;
  filtre.type = 'bandpass';
  filtre.frequency.value = f;
  filtre.Q.value = 1.4;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  src.connect(filtre).connect(g).connect(s);
  src.start(t);
  src.stop(t + duree + 0.02);
}

/** Petit coup sur du bois. */
function bois(c: BaseAudioContext, s: AudioNode, t: number, f: number, vol: number): void {
  onde(c, s, t, { f: f * 1.25, vers: f, duree: 0.09, vol, attaque: 0.002 });
  onde(c, s, t, { f: f * 2.6, duree: 0.035, vol: vol * 0.3, attaque: 0.002 });
  souffle(c, s, t, f * 2.2, 0.03, vol * 0.5);
}

/** Lame de bois accordée, façon marimba. */
function lame(c: BaseAudioContext, s: AudioNode, t: number, f: number, vol: number, duree = 0.5): void {
  onde(c, s, t, { f, duree, vol });
  onde(c, s, t, { f: f * 4, duree: duree * 0.25, vol: vol * 0.18 });
  souffle(c, s, t, f * 2, 0.02, vol * 0.2);
}

/** Clochette : partiels volontairement inharmoniques. */
function clochette(c: BaseAudioContext, s: AudioNode, t: number, f: number, vol: number, duree = 0.9): void {
  onde(c, s, t, { f, duree, vol });
  onde(c, s, t, { f: f * 2.76, duree: duree * 0.5, vol: vol * 0.3 });
  onde(c, s, t, { f: f * 5.4, duree: duree * 0.18, vol: vol * 0.1 });
}

/** Cran métallique d'un rouleau de compteur. */
function cran(c: BaseAudioContext, s: AudioNode, t: number, vol: number, f = 1500): void {
  onde(c, s, t, { f, duree: 0.03, vol: vol * 0.5, attaque: 0.002, forme: 'triangle' });
  onde(c, s, t, { f: f * 1.73, duree: 0.045, vol: vol * 0.25, attaque: 0.002 });
  souffle(c, s, t, f * 1.6, 0.018, vol * 0.7);
}

/** Pépiement : une note glissée vers le haut puis vers le bas. */
function pepiement(c: BaseAudioContext, s: AudioNode, t: number, f: number, vol: number): void {
  onde(c, s, t, { f, vers: f * 1.35, duree: 0.07, vol, attaque: 0.015 });
  onde(c, s, t + 0.06, { f: f * 1.35, vers: f * 0.95, duree: 0.1, vol: vol * 0.9, attaque: 0.015 });
}

export const recettes: Record<NomSon, Recette> = {
  clic: (c, s, t) => {
    bois(c, s, t, 520, 0.4);
    return 0.12;
  },

  // Deux oiseaux qui se répondent, sur une note chaude qui se lève.
  matin: (c, s, t) => {
    onde(c, s, t, { f: 261.6, duree: 1.2, vol: 0.12, attaque: 0.3 });
    onde(c, s, t + 0.15, { f: 392, duree: 1.1, vol: 0.09, attaque: 0.3 });
    pepiement(c, s, t + 0.1, 1900, 0.13);
    pepiement(c, s, t + 0.28, 1900, 0.13);
    pepiement(c, s, t + 0.46, 2250, 0.13);
    pepiement(c, s, t + 0.85, 1500, 0.08);
    pepiement(c, s, t + 1.03, 1690, 0.08);
    return 1.4;
  },

  // Tic-tac du disque sur 4 s : il accélère vers midi puis se calme.
  journee: (c, s, t) => {
    let x = 0;
    for (let i = 0; x < 3.9; i++) {
      const soleil = Math.sin((Math.PI * x) / 4);
      const grave = i % 2 === 1;
      bois(c, s, t + x, grave ? 640 : 860, 0.1 + 0.07 * soleil);
      cran(c, s, t + x, 0.05, grave ? 1300 : 1600);
      x += 0.34 - 0.16 * soleil;
    }
    return 4;
  },

  gain: (c, s, t) => {
    for (let i = 0; i < 5; i++) cran(c, s, t + i * 0.055, 0.22, 1300 + i * 90);
    clochette(c, s, t + 0.3, 784, 0.24, 0.7);
    clochette(c, s, t + 0.42, 1046.5, 0.24, 0.9);
    return 1.35;
  },

  // Deux lames graves et feutrées : un constat, pas une punition.
  perte: (c, s, t) => {
    lame(c, s, t, 392, 0.3, 0.4);
    lame(c, s, t + 0.17, 329.6, 0.28, 0.6);
    return 0.8;
  },

  // Deux coups de marteau, puis la sonnette de la maison.
  achat: (c, s, t) => {
    bois(c, s, t, 300, 0.5);
    bois(c, s, t + 0.15, 340, 0.5);
    clochette(c, s, t + 0.34, 880, 0.2, 0.8);
    return 1.15;
  },

  // Do majeur, lames puis clochettes, posé sur un accord tenu.
  vert: (c, s, t) => {
    for (const f of [130.8, 196, 329.6]) onde(c, s, t, { f, duree: 2.1, vol: 0.12, attaque: 0.12 });
    const notes: [number, number][] = [[0, 392], [0.16, 523.3], [0.32, 659.3], [0.48, 784], [0.8, 659.3], [0.96, 784]];
    for (const [d, f] of notes) lame(c, s, t + d, f, 0.26, 0.6);
    clochette(c, s, t + 0.48, 1568, 0.08, 0.7);
    lame(c, s, t + 1.12, 1046.5, 0.26, 0.9);
    clochette(c, s, t + 1.12, 1046.5, 0.18, 1.1);
    clochette(c, s, t + 1.24, 1318.5, 0.1, 1);
    return 2.25;
  },
};
