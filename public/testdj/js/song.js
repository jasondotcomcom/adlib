// song.js — the beat as data: vibes, the current pattern, share links, dice.
// No audio in here, so it runs in node for tests.

export const ROWS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'perc', 'bass'];
export const ROW_LABELS = ['Kick', 'Snare', 'Clap', 'Hat', 'Open', 'Rim', 'Bass'];
export const STEPS = 16;

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};
// Scale degrees that make the pentatonic for leads (keeps melodies out of trouble)
const PENTA = { minor: [0, 2, 3, 4, 6], dorian: [0, 2, 3, 4, 6], major: [0, 1, 2, 4, 5] };

const p = s => s.replace(/\s/g, '').split('').map(c => (c === 'x' ? 1 : 0));

// Ordered chill to chaotic. `half` vibes run a half-time grid: the number shown
// is the felt tempo (140), the grid step is an 8th note at that tempo.
export const VIBES = [
  {
    id: 'lofi', name: 'Lo-Fi', bpm: 76, swing: 62, key: 51, scale: 'major', prog: [1, 4, 0, 5],
    kit: 'dusty', bass: 'round', lead: 'keys', pad: false, lazy: true, crackle: true, leadDensity: 0.5,
    chords: 'ep', comp: [[0, 7, 0.8], [10, 5, 0.55]],
    pat: ['x......x..x.....', '....x.......x...', '................', 'x.x.x.x.x.x.x.x.', '...........x....', '..............x.', 'x......x..x.....'],
  },
  {
    id: 'soul', name: 'Soul', bpm: 84, swing: 58, key: 51, scale: 'dorian', prog: [0, 5, 3, 4],
    kit: 'dusty', bass: 'round', lead: 'keys', pad: false, lazy: true, leadDensity: 0.6,
    chords: 'organ', comp: [[0, 6, 0.8], [6, 2, 0.5], [11, 4, 0.7]],
    pat: ['x.........x..x..', '....x.......x...', '................', 'x.x.x.x.x.x.x.x.', '.............x..', '..x...........x.', 'x.....x...x.....'],
  },
  {
    id: 'boombap', name: 'Boom Bap', bpm: 90, swing: 58, key: 55, scale: 'minor', prog: [0, 0, 5, 4],
    kit: 'dusty', bass: 'round', lead: 'pluck', pad: false, lazy: true, leadDensity: 0.55,
    comp: [[0, 3, 0.9], [7, 2, 0.6], [10, 4, 0.7]],
    pat: ['x.......x.x.....', '....x.......x...', '................', 'x.x.x.x.x.x.x.x.', '.............x..', '...........x....', 'x.......x.x.....'],
  },
  {
    id: 'gfunk', name: 'G-Funk', bpm: 94, swing: 57, key: 56, scale: 'minor', prog: [0, 0, 5, 4],
    kit: 'clean', bass: 'round', glide: true, lead: 'worm', pad: false, leadDensity: 0.45,
    chords: 'synth', comp: [[0, 12, 0.7], [14, 2, 0.5]],
    pat: ['x.......x..x....', '....x.......x..x', '....x.......x...', 'x.x.x.x.x.x.x.x.', '.......x........', '...x............', 'x..x....x..x..x.'],
  },
  {
    id: 'afro', name: 'Afrobeats', bpm: 106, swing: 54, key: 55, scale: 'major', prog: [5, 3, 0, 4],
    kit: 'clean', bass: 'round', lead: 'pluck', pad: false, leadDensity: 0.7,
    chords: 'pluck', comp: [[2, 2, 0.7], [6, 2, 0.6], [10, 2, 0.7], [14, 2, 0.6]],
    pat: ['x..x..x...x..x..', '....x.......x...', '................', 'x.x.x.x.x.x.x.x.', '.......x........', '..x......x.x....', 'x..x..x...x.....'],
  },
  {
    id: 'trap', name: 'Trap', bpm: 70, half: true, swing: 50, key: 50, scale: 'minor', prog: [0, 0, 5, 4],
    kit: 'clean', bass: '808', lead: 'bell', pad: true, rolls: true, leadDensity: 0.5,
    comp: [],
    pat: ['x......x..x.....', '................', '....x.......x...', 'xxxxxxxxxxxxxxxx', '......x.........', '...x......x.....', 'x......x..x.....'],
  },
  {
    id: 'drill', name: 'Drill', bpm: 71, half: true, swing: 50, key: 47, scale: 'minor', prog: [0, 5, 4, 0],
    kit: 'clean', bass: '808', glide: true, lead: 'bell', pad: true, rolls: true, leadDensity: 0.4,
    chords: 'strings', comp: [],
    pat: ['x..x..x...x.....', '....x.........x.', '............x...', 'x.xx.xx.x.xx.xx.', '...............x', '.........x......', 'x..x..x...x..x..'],
  },
  {
    id: 'jersey', name: 'Jersey', bpm: 135, swing: 50, key: 50, scale: 'minor', prog: [0, 3, 0, 4],
    kit: 'crunch', bass: '808', lead: 'pluck', pad: true, rolls: true, leadDensity: 0.6,
    chords: 'stab', comp: [[0, 2, 0.7], [3, 2, 0.6], [6, 2, 0.6], [10, 2, 0.7], [13, 2, 0.6]],
    pat: ['x...x...x..x..x.', '................', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..x...x...x...x.', '.x.......x......', 'x...x...x..x..x.'],
  },
  {
    id: 'hyphy', name: 'Hyphy', bpm: 100, swing: 52, key: 51, scale: 'minor', prog: [0, 0, 3, 4],
    kit: 'clean', bass: '808', glide: true, lead: 'pluck', pad: false, leadDensity: 0.55, chords: 'stab',
    comp: [[0, 1, 0.8], [3, 1, 0.6], [8, 1, 0.8], [11, 1, 0.6]],
    pat: ['x..x....x.x.....', '....x.......x...', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..............x.', '......x.......x.', 'x..x....x.x...x.'],
  },
  {
    id: 'jazzrap', name: 'Jazz Rap', bpm: 88, swing: 61, key: 50, scale: 'dorian', prog: [1, 4, 0, 0],
    kit: 'dusty', bass: 'round', lead: 'horn', pad: false, lazy: true, crackle: true, leadDensity: 0.45, chords: 'ep',
    comp: [[0, 4, 0.7], [6, 2, 0.5], [10, 4, 0.6]],
    pat: ['x.........x.....', '....x.......x...', '................', 'x.xx.xx.x.xx.xx.', '..............x.', '..x.......x.....', 'x...x.x...x.x...'],
  },
  {
    id: 'phonk', name: 'Phonk', bpm: 136, swing: 50, key: 49, scale: 'minor', prog: [0, 0, 5, 6],
    kit: 'crunch', bass: '808', glide: true, lead: 'bell', pad: true, rolls: true, cowbell: true, leadDensity: 0.4, chords: 'strings',
    comp: [],
    pat: ['x......x..x.....', '................', '....x.......x...', 'x.x.x.x.x.x.x.x.', '................', 'x..x..x.x..x..x.', 'x......x..x.....'],
  },
].map(v => ({ ...v, pat: v.pat.map(p) }));

// When a song varies, its chord instrument and melody voice rotate through what fits the style.
// The first in each list is the style's own; Classic sound always keeps piano and the original lead.
export const CHORD_SETS = {
  lofi: ['ep', 'piano', 'pluck'], soul: ['organ', 'ep', 'strings'], boombap: ['piano', 'ep', 'strings', 'organ', 'stab'],
  gfunk: ['synth', 'ep'], afro: ['pluck', 'ep', 'organ'], trap: ['piano', 'strings', 'pluck'], drill: ['strings', 'piano'],
  jersey: ['stab', 'synth'], hyphy: ['stab', 'synth', 'pluck'], jazzrap: ['ep', 'piano', 'organ'], phonk: ['strings', 'organ'],
};
export const LEAD_SETS = {
  lofi: ['pluck', 'bell'], soul: ['whistle', 'horn', 'pluck'], boombap: ['pluck', 'horn', 'bell', 'whistle'], gfunk: ['worm', 'whine', 'squiggle'],
  afro: ['pluck', 'bell'], trap: ['bell', 'pluck'], drill: ['bell', 'whistle'], jersey: ['pluck', 'bell'],
  hyphy: ['pluck', 'whistle'], jazzrap: ['horn', 'pluck'], phonk: ['cowbell'],
};
const FULL_LEAD = { phonk: 'cowbell' };                      // on Full, Phonk's melody is always the cowbell
const pickFrom = (sets, id, fallback, salt) => { const l = sets[id]; return song.vary && l ? l[Math.floor(song.seed / salt) % l.length] : fallback; };
export const chordInstrument = () => { const v = vibe(); return song.tone !== 'full' ? 'piano' : pickFrom(CHORD_SETS, v.id, v.chords || 'piano', 11); };
export const leadVoice = () => { const v = vibe(); return song.tone !== 'full' ? v.lead : pickFrom(LEAD_SETS, v.id, FULL_LEAD[v.id] || v.lead, 13); };

// Picking a style by hand: its own drums, but a fresh take on the chords, build and melody
export function pickVibe(id, r = Math.random) { loadVibe(id); song.seed = 1 + Math.floor(r() * 46655); song.vary = true; melodyCache = null; }

// More than one chord rhythm per style; the first is each style's original
export const COMPS = {
  lofi: [[[0, 7, 0.8], [10, 5, 0.55]], [[0, 4, 0.7], [8, 4, 0.6]], [[2, 3, 0.7], [10, 3, 0.6]], [[0, 12, 0.7]]],
  soul: [[[0, 6, 0.8], [6, 2, 0.5], [11, 4, 0.7]], [[0, 2, 0.8], [3, 2, 0.6], [8, 2, 0.8], [11, 4, 0.6]], [[0, 8, 0.7], [8, 8, 0.6]]],
  boombap: [[[0, 3, 0.9], [7, 2, 0.6], [10, 4, 0.7]], [[0, 2, 0.9], [6, 2, 0.6], [12, 3, 0.7]], [[0, 8, 0.8]], [[4, 2, 0.7], [12, 2, 0.7]]],
  gfunk: [[[0, 12, 0.7], [14, 2, 0.5]], [[0, 6, 0.7], [8, 6, 0.6]], [[0, 3, 0.7], [4, 3, 0.5], [8, 3, 0.7], [12, 3, 0.5]]],
  afro: [[[2, 2, 0.7], [6, 2, 0.6], [10, 2, 0.7], [14, 2, 0.6]], [[0, 2, 0.7], [3, 2, 0.6], [8, 2, 0.7], [11, 2, 0.6]], [[2, 1, 0.7], [6, 1, 0.6], [9, 1, 0.6], [13, 1, 0.7]]],
  jersey: [[[0, 2, 0.7], [3, 2, 0.6], [6, 2, 0.6], [10, 2, 0.7], [13, 2, 0.6]], [[0, 1, 0.8], [4, 1, 0.7], [7, 1, 0.7], [10, 1, 0.8]], [[2, 2, 0.7], [6, 2, 0.7], [14, 2, 0.7]]],
  hyphy: [[[0, 1, 0.8], [3, 1, 0.6], [8, 1, 0.8], [11, 1, 0.6]], [[0, 1, 0.8], [6, 1, 0.6], [8, 1, 0.8], [14, 1, 0.6]], [[3, 1, 0.7], [6, 1, 0.7], [11, 1, 0.7], [14, 1, 0.7]]],
  jazzrap: [[[0, 4, 0.7], [6, 2, 0.5], [10, 4, 0.6]], [[0, 2, 0.7], [3, 3, 0.5], [8, 2, 0.7], [12, 3, 0.5]], [[0, 8, 0.6], [8, 8, 0.5]]],
};

export const KITS = ['clean', 'dusty', 'crunch', 'you'];      // 'you' is a kit cut from the player's own voice

export const vibeById = id => VIBES.find(v => v.id === id) || VIBES[2];

// The one live song. Everything else reads this.
export const song = {
  vibe: 'boombap', bpm: 90, swing: 58, key: 0, seed: 1, kit: 'dusty',
  keys: true, lead: true, bass: true, walk: false, vary: false, tone: 'full', vox: 'chops',   // vox: how a voice beat's melody uses your phrase
  pads: null,          // a voice beat's hook played on the syllable pads and kept: 32 sixteenths of [pad + 1, semitones], or null for adlib's own
  pat: ROWS.map(() => new Array(STEPS).fill(0)),
};

export const vibe = () => vibeById(song.vibe);
export const shownBpm = () => (vibe().half ? song.bpm * 2 : song.bpm);

export function loadVibe(id) {
  const v = vibeById(id);
  song.vibe = v.id; song.bpm = v.bpm; song.swing = v.swing; song.kit = v.kit; song.key = 0;
  song.pat = v.pat.map(r => r.slice());
  song.keys = true; song.lead = true; song.bass = true; song.vary = false;
  melodyCache = null;
}

// ---------- seeded randomness (so a shared link plays the same melody) ----------
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (a, b = 0, c = 0) => rng((a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ 0x9E3779B9)();

// ---------- harmony ----------
const fold = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

// more than one progression per style, so two beats of the same style don't share chords;
// the first is each style's original
const PROGS = {
  lofi: [[1, 4, 0, 5], [0, 5, 3, 4], [3, 4, 2, 5], [1, 4, 2, 5]],
  soul: [[0, 5, 3, 4], [0, 3, 4, 3], [1, 4, 0, 0], [0, 6, 5, 4]],
  boombap: [[0, 0, 5, 4], [0, 3, 0, 4], [0, 5, 6, 4], [0, 0, 3, 5]],
  gfunk: [[0, 0, 5, 4], [0, 3, 0, 3], [0, 5, 3, 4], [0, 6, 5, 6]],
  afro: [[5, 3, 0, 4], [0, 4, 5, 3], [3, 4, 0, 0], [5, 4, 3, 4]],
  trap: [[0, 0, 5, 4], [0, 5, 0, 6], [0, 2, 5, 4], [0, 0, 6, 5]],
  drill: [[0, 5, 4, 0], [0, 6, 5, 4], [0, 0, 5, 6], [0, 3, 5, 4]],
  jersey: [[0, 3, 0, 4], [0, 5, 3, 4], [0, 4, 5, 0], [0, 3, 5, 6]],
  hyphy: [[0, 0, 3, 4], [0, 5, 0, 4], [0, 3, 5, 4], [0, 0, 6, 5]],
  jazzrap: [[1, 4, 0, 0], [1, 4, 0, 5], [0, 5, 1, 4], [2, 5, 1, 4]],
  phonk: [[0, 0, 5, 6], [0, 1, 0, 5], [0, 5, 6, 5], [0, 6, 0, 1]],
};
// In the hook the same progression starts from a different chord: the seed picks where, among the
// starts that aren't the verse's first chord.
export function chordFor(bar, part = 'verse') {
  const v = vibe(), sc = SCALES[v.scale], root = v.key + song.key;
  const prog = song.vary ? (PROGS[v.id] || [v.prog])[song.seed % (PROGS[v.id] || [v.prog]).length] : v.prog;
  if (part === 'hook') { const lifts = [1, 2, 3].filter(k => prog[k] !== prog[0]); if (lifts.length) bar += lifts[Math.floor(hash(song.seed, 91, 3) * lifts.length)]; }
  const deg = prog[((bar % 4) + 4) % 4];
  const tone = k => { const d = deg + k; return root + sc[d % 7] + 12 * Math.floor(d / 7); };
  const r = tone(0);
  return {
    deg,
    root: r,
    bass808: fold(r, 28, 40),   // E1..E2, where an 808 lives
    bassRound: fold(r, 33, 45),
    // rootless-ish voicing in the middle of the keyboard: 3rd, 5th, 7th, 9th
    keys: [fold(tone(2), 55, 67), fold(tone(4), 58, 70), fold(tone(6), 60, 72), fold(tone(8), 62, 74)],
    pad: [fold(r, 48, 59), fold(tone(2), 55, 66), fold(tone(4), 55, 66)],
    tones: [tone(0), tone(2), tone(4)],
  };
}

// The bassline's note for a hit, as semitones above the chord's root. The original line is
// the root with the odd fifth (or octave on an 808). A walking line, which New melody turns
// on, moves through tones that fit the chord: root on the one, chord tones on the beats,
// and passing scale steps on the weak sixteenths. Seeded, so a link plays the same line.
export function bassStep(bar, s, is808, part = 'verse') {
  const h = hash(((bar % 4) + 4) % 4, s, song.seed + 11);
  if (!song.walk) return s % 4 !== 0 && h < 0.22 ? (is808 ? 12 : 7) : 0;
  if (s === 0) return 0;
  const v = vibe(), sc = SCALES[v.scale], root = v.key + song.key, deg = chordFor(bar, part).deg;
  const tone = k => { const d = deg + k; return root + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7); };
  const r = tone(0), off = k => tone(k) - r;
  const strong = [0, 0, off(4), 12, off(2), off(6)];          // root, fifth, octave, third, seventh
  const pass = [off(1), off(3), off(-1) + 12, off(5)];          // steps between them
  const pool = s % 2 ? pass.concat(strong) : strong;
  return pool[Math.floor(hash(bar % 4, s, song.seed + 29) * pool.length)];
}

// ---------- signature sounds: where each style's own sound lands ----------
// Every choice here comes from the seed, so a link always plays the same thing. None of it
// touches song.pat: the engine plays these around the pattern. Bars loop every four or eight.
const loop = (bar, n) => ((bar % n) + n) % n;
const lastHit = row => { for (let s = STEPS - 1; s >= 0; s--) if (row[s]) return s; return -1; };
// The 808 slides: into a note from the one before, mostly the last note of a phrase; in Drill
// the last note of every two bars also slides up as it goes.
const SLIDES = { trap: [0.22, 0.85], drill: [0.45, 0.5], phonk: [0.25, 0.7] };      // [any note, the phrase's last note]
export function bassMove(bar, s) {
  const p = SLIDES[song.vibe]; if (!p || !song.pat[6][s]) return null;
  const b = loop(bar, 4), end = b % 2 === 1 && s === lastHit(song.pat[6]);
  const into = s > 0 && hash(b * 16 + s, song.seed, 41) < p[end ? 1 : 0];
  const up = end && song.vibe === 'drill' ? (hash(b, song.seed, 43) < 0.7 ? 12 : 7) : 0;
  return into || up ? { into, up } : null;
}
// A hat roll that changes speed: two 16ths, then 32nds or triplets, getting louder, sometimes
// falling in pitch. At most one a bar. Returns [step, how loud, semitones] with steps in between.
export function hatRollAt(bar, open) {
  const base = { trap: 0.6, drill: 0.4 }[song.vibe], chance = open ? 1 : base; if (!base || !song.pat[3].some(Boolean)) return null;
  const b = loop(bar, 8), h = k => hash(b, song.seed, k); if (h(51) >= chance) return null;
  const from = [2, 4, 8, 10, 12][Math.floor(h(52) * 5)], per = song.vibe === 'drill' || h(53) < 0.45 ? 3 : 2, fall = h(54) < 0.35 ? -1 : 0, hits = [];
  for (let k = 0; k < 4; k++) for (let j = 0; j < (k < 2 ? 1 : per); j++) hits.push(from + k + j / (k < 2 ? 1 : per));
  return { from, to: from + 4, hits: hits.map((x, i) => [x, 0.3 + (0.5 * i) / (hits.length - 1), fall * i]) };
}
// Steps for the sounds that answer the pattern: the Jersey squeak (two steps with no kick, right
// after one), the Afrobeats log drum and the Hyphy slap (off the beat, clear of the bass).
export function squeakAt(bar) {
  const k = song.pat[0], ok = []; for (let s = 1; s < 15; s++) if (k[s - 1] && !k[s] && !k[s + 1]) ok.push(s);
  return (ok.length ? ok : [6])[Math.floor(hash(loop(bar, 2), song.seed, 61) * Math.max(1, ok.length))];
}
const LOGS = [[3, 6, 11, 14], [2, 5, 10, 13], [3, 7, 10, 14], [2, 7, 11, 13]];
export function logAt(bar, s) {                          // semitones above the chord's root, or null
  const line = LOGS[Math.floor(hash(song.seed, 63, 1) * LOGS.length)]; if (!line.includes(s) || song.pat[6][s]) return null;
  const h = hash(loop(bar, 4) * 16 + s, song.seed, 64); return h < 0.15 ? null : h < 0.6 ? 0 : h < 0.85 ? 7 : 12;
}
export function slapAt(bar, s, open) {
  if (s % 4 !== 2) return false; if (open) return true;
  const free = [2, 6, 10, 14].filter(x => !song.pat[6][x]), pool = free.length > 1 ? free : [2, 6, 10, 14];
  const at = Math.floor(hash(loop(bar, 2), song.seed, 66) * pool.length); return s === pool[at] || s === pool[(at + 2) % pool.length];
}
export const RIDE = { 0: 0.8, 4: 1, 7: 0.55, 8: 0.8, 12: 1, 15: 0.55 };   // ding, ding-a, ding, ding-a: the swung 16th falls just before the beat
export const stabKind = () => (hash(song.seed, 68, 1) < 0.5 ? 'strings' : 'horn');

// ---------- feel ----------
// How loose each style plays: the most a hat or ghost note drifts, in milliseconds either way,
// and how much its loudness wanders. Kicks, claps and the main snare never drift.
const FEEL = { lofi: [8, 0.2], boombap: [7, 0.18], soul: [5, 0.15], jazzrap: [5, 0.16], gfunk: [4, 0.13], afro: [3, 0.12], hyphy: [3, 0.11], phonk: [2, 0.09], jersey: [1.5, 0.08], trap: [0.8, 0.06], drill: [0.8, 0.05] };
export function feel(bar, s, row) {
  if (row === 0 || row === 2 || (row === 1 && vibe().pat[1][s])) return { late: 0, vel: 1 };
  const [ms, wander] = FEEL[song.vibe] || [3, 0.1], k = loop(bar, 8) * 16 + s;
  return { late: (hash(k, row + 101, song.seed) - 0.5) * 2 * ms / 1000, vel: 1 + (hash(k, row + 111, song.seed) - 0.5) * 2 * wander };
}

// ---------- fills ----------
// Something small every fourth bar and something bigger every eighth, laid over the pattern and
// never written into it. A hit is [step, row, how loud, semitones]; steps can fall in between.
// Rows are the drum rows, plus three of the signature drums by name.
const run = (from, to, per, row, v0, v1, fall = 0) => { const out = [], n = (to - from) * per; for (let i = 0; i < n; i++) out.push([from + i / per, row, v0 + ((v1 - v0) * i) / Math.max(1, n - 1), fall * i]); return out; };
const flam = (s, row, v, semis = 0) => [[s - 0.18, row, v * 0.45, semis], [s, row, v, semis]];
const FILLS = {
  // small: the last two to four 16ths
  hats: run(14, 16, 2, 3, 0.35, 0.7), hatTrip: run(14, 16, 3, 3, 0.3, 0.7), hatFall: run(13, 16, 2, 3, 0.65, 0.35, -1),
  snTrip: [[14, 1, 0.4, 0], [14.67, 1, 0.55, 0], [15.33, 1, 0.7, 0]], snStut: [[13, 1, 0.3, 0], [14, 1, 0.45, 0], [15, 1, 0.65, 0]],
  kickStut: [[14, 0, 0.75, 0], [15, 0, 0.6, 0]], kickRoll: [[14, 0, 0.5, 0], [14.5, 0, 0.45, 0], [15, 0, 0.5, 0], [15.5, 0, 0.6, 0]],
  open: [[14, 4, 0.75, 0]], tom: [...flam(14, 1, 0.6, -7), [15, 1, 0.5, -10]], flam: flam(15, 1, 0.65),
  rims: [[13, 5, 0.6, 0], [14, 5, 0.8, 0], [15, 5, 0.6, 0]], shake: run(14, 16, 2, 'shaker', 0.5, 1), logs: [[13, 'log', 0.7, 7], [14, 'log', 0.8, 5], [15, 'log', 0.9, 0]],
  rideSn: [[13, 'ride', 0.6, 0], [14, 'ride', 0.9, 0], [14, 1, 0.3, 0], [15, 1, 0.5, 0]],
  // bigger: up to the whole second half of the bar
  snRoll: [...run(8, 12, 0.5, 1, 0.3, 0.4), ...run(12, 14, 1, 1, 0.45, 0.55), ...run(14, 16, 2, 1, 0.55, 0.85)],
  snTrips: run(12, 16, 1.5, 1, 0.35, 0.85), hatStorm: [...run(10, 12, 2, 3, 0.35, 0.5), ...run(12, 16, 3, 3, 0.4, 0.75, -0.5), [12, 1, 0.6, 0], [15, 1, 0.7, 0]],
  stutter: [[10, 0, 0.7, 0], [11, 0, 0.55, 0], [13, 1, 0.45, 0], [14, 0, 0.7, 0], [14.5, 0, 0.55, 0], [15, 1, 0.8, 0]],
  toms: [[8, 1, 0.55, -3], [9, 1, 0.45, -3], [10, 1, 0.55, -6], [11, 1, 0.5, -6], [12, 1, 0.65, -9], [13, 1, 0.55, -9], [14, 0, 0.8, 0], ...flam(15, 1, 0.8)],
  kicks: [...run(8, 12, 0.5, 0, 0.5, 0.5), ...run(12, 14, 1, 0, 0.5, 0.5), ...run(14, 16, 2, 0, 0.42, 0.6)], kickTrips: [...run(8, 16, 0.75, 0, 0.45, 0.62), [15, 2, 0.6, 0]],
  rideRoll: [[10, 'ride', 0.7, 0], [12, 'ride', 0.8, 0], [12.67, 1, 0.35, 0], [13.33, 1, 0.45, 0], [14, 'ride', 1, 0], [14.67, 1, 0.6, 0], [15.33, 1, 0.75, 0]],
  logRun: [[8, 'log', 0.8, 12], [9.33, 'log', 0.8, 7], [10.67, 'log', 0.8, 5], [12, 'log', 0.9, 7], [13, 'log', 0.8, 5], [14, 'log', 0.9, 0], ...run(12, 16, 2, 'shaker', 0.4, 1), [15, 5, 0.8, 0]],
  clave: [[8, 5, 0.7, 0], [11, 5, 0.8, 0], [13, 5, 0.7, 0], [14, 1, 0.5, 0], [15, 1, 0.75, 0], ...run(14, 16, 2, 'shaker', 0.5, 1)],
};
// what each style reaches for: small ones, full fills, and the breathers in between
const VOCAB = {
  lofi: [['kickStut', 'open', 'flam', 'tom'], ['stutter', 'toms'], ['drop', 'swell']], soul: [['tom', 'open', 'snStut', 'flam'], ['toms', 'snRoll'], ['swell', 'drop']],
  boombap: [['kickStut', 'snStut', 'flam', 'open'], ['stutter', 'toms', 'snRoll'], ['drop', 'swell']], gfunk: [['open', 'tom', 'rims'], ['toms', 'snRoll'], ['swell', 'drop']],
  afro: [['shake', 'logs', 'rims'], ['logRun', 'clave'], ['drop', 'swell']], trap: [['hats', 'hatTrip', 'snTrip', 'hatFall'], ['hatStorm', 'snRoll', 'snTrips'], ['drop', 'swell']],
  drill: [['hatTrip', 'snTrip', 'hatFall'], ['snTrips', 'hatStorm'], ['swell', 'drop']], jersey: [['kickRoll', 'kickStut', 'open'], ['kicks', 'kickTrips'], ['drop', 'swell']],
  hyphy: [['rims', 'kickRoll', 'snStut'], ['stutter', 'snRoll', 'kicks'], ['drop', 'swell']], jazzrap: [['rideSn', 'snTrip', 'flam'], ['rideRoll', 'toms'], ['swell', 'drop']],
  phonk: [['hats', 'rims', 'snTrip'], ['snRoll', 'hatStorm', 'kicks'], ['drop', 'swell']],
};
// The cycle: sixteen bars, then eight. The full fills sit where it turns.
export const VERSE = 16, HOOK = 8;
// The fill in bar n, counted from the top of the cycle, or null. The bar before a turn gets a full
// fill, the eighth bar gets a drop-out or a swell, the fourth and twelfth get a small one. Each
// list is walked in order from a seeded start, so neighbours are never the same. Someone who has
// kept their own drums gets only the ones every eight bars.
export function fillAt(n, keptDrums = false) {
  if (n < 0 || n % 4 !== 3) return null;
  const [small, big, air] = VOCAB[song.vibe] || VOCAB.boombap, c = n % (VERSE + HOOK), lap = Math.floor(n / (VERSE + HOOK));
  const pick = (list, salt, k) => list[(Math.floor(hash(song.seed, salt, 7) * list.length) + k) % list.length];
  if (n % 8 === 3) { if (keptDrums) return null; const name = pick(small, 81, (n - 3) / 8); return { size: 'small', name, hits: FILLS[name] }; }
  if (c === VERSE - 1 || c === VERSE + HOOK - 1) { const name = pick(big, 82, lap * 2 + (c === VERSE - 1 ? 0 : 1)); return { size: 'big', name, hits: FILLS[name], turn: true }; }
  const name = pick(air, 83, lap); return { size: 'big', name, hits: name === 'drop' ? [[15, 1, 0.5, 0]] : [], drop: name === 'drop', swell: name === 'swell' };
}

// The note a third above, in the key: two scale steps up from the nearest scale tone.
export function harmonyAbove(midi) {
  const v = vibe(), sc = SCALES[v.scale], root = v.key + song.key;
  const rel = (((midi - root) % 12) + 12) % 12, oct = midi - rel;
  let i = 0; for (let k = 1; k < sc.length; k++) if (Math.abs(sc[k] - rel) < Math.abs(sc[i] - rel)) i = k;
  const j = i + 2; return oct + sc[j % sc.length] + 12 * Math.floor(j / sc.length);
}

// 4-bar lead line: a 2-bar motif, then the same motif with a new ending.
let melodyCache = null;
export function melody() {
  const sig = [song.vibe, song.seed, song.key, song.vary].join('|');
  if (melodyCache && melodyCache.sig === sig) return melodyCache.notes;
  const v = vibe(), sc = SCALES[v.scale], pent = PENTA[v.scale], root = v.key + song.key + 12;
  const r = rng(song.seed * 7919 + 13);
  const pitch = i => { const o = Math.floor(i / 5), d = pent[((i % 5) + 5) % 5]; return root + sc[d] + 12 * o; };
  // Beats made from a phrase pick one of five shapes; older beats keep the original walk
  const shape = song.vary ? (song.seed >> 2) % 5 : 0;
  if (shape) { const notes = shapedMelody(shape, r, pitch, v); melodyCache = { sig, notes }; return notes; }
  const motif = [];
  let idx = 2 + Math.floor(r() * 3);
  for (let s = 0; s < 32; s++) {
    const strong = s % 4 === 0, mid = s % 2 === 0;
    let prob = (strong ? 0.34 : mid ? 0.3 : 0.1) * v.leadDensity * 1.6;
    if (s === 0) prob = 0.85;
    if (s % 16 > 12) prob *= 0.4;                   // leave the end of the bar for the rapper
    if (motif.length && s - motif[motif.length - 1].s < 2) prob *= 0.3;
    if (r() < prob) {
      const step = [-2, -1, -1, 1, 1, 2, 0][Math.floor(r() * 7)];
      idx = Math.max(0, Math.min(8, idx + step));
      motif.push({ s, i: idx, len: 1 + Math.floor(r() * 3) });
    }
  }
  const answer = motif.map(n => ({ ...n, s: n.s + 32 }));
  // new ending: last two notes resolve down toward the root
  for (let k = Math.max(0, answer.length - 2); k < answer.length; k++) answer[k].i = k === answer.length - 1 ? 0 + 5 * (r() < 0.4 ? 1 : 0) : 1 + Math.floor(r() * 2);
  const notes = [...motif, ...answer].map(n => ({ s: n.s, midi: pitch(n.i), len: n.len }));
  melodyCache = { sig, notes };
  return notes;
}

// ---------- the hook ----------
// Bars counted from the top of the cycle: sixteen of verse, eight of hook. A clip is sixteen bars
// long, so it starts halfway down a verse: the last eight bars of it, then the eight of hook.
export const songBar = (n, clip) => (clip && n >= 0 ? n + 8 : n);
export function sectionAt(n) {
  if (n < 0) return { part: 'build', at: n };
  const c = n % (VERSE + HOOK); return c < VERSE ? { part: 'verse', at: c } : { part: 'hook', at: c - VERSE };
}
// The hook's line comes from the same seed: for half of them a second line in another shape, for
// the other half the verse's own line lifted a third, in the key (the engine adds the harmony).
export const hookKind = () => (hash(song.seed, 92, 3) < 0.5 ? 'second' : 'lifted');
let hookCache = null;
export function hookMelody() {
  const sig = [song.vibe, song.seed, song.key, song.vary].join('|');
  if (hookCache && hookCache.sig === sig) return hookCache.notes;
  const v = vibe(), sc = SCALES[v.scale], pent = PENTA[v.scale], root = v.key + song.key + 12, was = song.vary ? (song.seed >> 2) % 5 : 0;
  const pitch = i => { const o = Math.floor(i / 5), d = pent[((i % 5) + 5) % 5]; return root + sc[d] + 12 * o; };
  const shapes = [1, 2, 4].filter(x => x !== was);
  const notes = hookKind() === 'lifted' && was !== 4 ? melody().map(n => ({ ...n, midi: harmonyAbove(n.midi) }))       // an arpeggio follows the chords, so it can't just be moved
    : shapedMelody(shapes[Math.floor(hash(song.seed, 93, 3) * shapes.length)], rng(song.seed * 7919 + 104729), pitch, v, 'hook').sort((a, b) => a.s - b.s);
  hookCache = { sig, notes }; return notes;
}
// What joins in for the hook: strings on top, a wide pad, or the style's own sound opening up
const OPENS = ['trap', 'drill', 'jersey', 'soul', 'afro', 'hyphy', 'jazzrap'];
export function hookLayer() { const l = ['strings', 'pad'].concat(OPENS.includes(song.vibe) ? ['open'] : []); return l[Math.floor(hash(song.seed, 94, 3) * l.length)]; }

// ---------- dice ----------
// Mutate toward the vibe: anchors stay, everything else gets a weighted roll.
const ADD = [
  s => (s % 2 ? 0.07 : s % 4 ? 0.2 : 0.12),            // kick
  s => (s % 2 ? 0.05 : 0.03),                           // snare ghosts
  () => 0.02,                                            // clap
  s => (s % 2 ? 0.3 : 0.9),                             // hat
  s => (s % 4 === 2 ? 0.16 : 0.03),                     // open hat
  s => (s % 2 ? 0.14 : 0.07),                           // rim
  s => (s % 2 ? 0.07 : s % 4 ? 0.2 : 0.12),             // bass
];
export function diceRow(row, r = Math.random) {
  const base = vibe().pat[row], out = new Array(STEPS).fill(0);
  for (let s = 0; s < STEPS; s++) {
    const anchor = (row === 0 && s === 0) || ((row === 1 || row === 2) && base[s]);
    if (anchor) out[s] = base[s];
    else if (base[s]) out[s] = r() < 0.72 ? 1 : 0;
    else out[s] = r() < ADD[row](s) * (row === 3 && !base.some((x, i) => x && i % 2) ? 0.35 : 1) ? 1 : 0;
  }
  if (row === 0 || row === 6) out[0] = 1;
  song.pat[row] = out;
}
// Roll a new beat. Four rolls in five land on a different style, with that style's tempo
// and feel. A beat made of your voice stays made of your voice.
let stayed = false;
export function rollBeat(r = Math.random) {
  const move = stayed || r() < 0.8; stayed = !move;      // it never stays put twice running
  if (move) {
    const others = VIBES.filter(v => v.id !== song.vibe), mine = song.kit === 'you';
    loadVibe(others[Math.floor(r() * others.length)].id);
    if (mine) song.kit = 'you';
  }
  diceAll(r);
  song.vary = true;                                       // a roll gets its own chords, build and melody shape
}
export function diceAll(r = Math.random) {
  for (let i = 0; i < ROWS.length; i++) diceRow(i, r);
  // bass mostly rides the kick: that is what makes a beat feel like one instrument
  for (let s = 0; s < STEPS; s++) if (r() < 0.75) song.pat[6][s] = song.pat[0][s];
  song.seed = 1 + Math.floor(r() * 46655);
  melodyCache = null;
}
export function newMelody(r = Math.random) { song.seed = 1 + Math.floor(r() * 46655); song.walk = true; song.vary = true; melodyCache = null; }

// The other melody shapes: a repeating riff, call and response, a few long notes, and a
// rolling arpeggio through the chords. Each leaves room at the end of the bar for the rapper.
function shapedMelody(shape, r, pitch, v, part) {
  const out = [];
  if (shape === 1) {                                   // riff: one short figure, repeated, changed in the last bar
    const fig = []; let idx = 2 + Math.floor(r() * 3);
    for (let s = 0; s < 8; s++) if (s === 0 || r() < 0.4) { idx = Math.max(0, Math.min(8, idx + [-1, 1, 2, -2, 0][Math.floor(r() * 5)])); fig.push({ s, i: idx, len: 1 + Math.floor(r() * 2) }); }
    for (let b = 0; b < 8; b++) for (const n of fig) { const s = b * 8 + n.s; if (s % 16 > 13) continue; out.push({ s, i: b >= 6 ? n.i + (b === 7 ? -1 : 1) : n.i, len: n.len }); }
  } else if (shape === 2) {                            // call and response: a line, space, the line again higher, then an answer
    const call = []; let idx = 2 + Math.floor(r() * 2);
    for (let s = 0; s < 12; s++) if (s === 0 || (s % 2 === 0 && r() < 0.55)) { idx = Math.max(0, Math.min(7, idx + [-1, 1, 1, 2, -1][Math.floor(r() * 5)])); call.push({ s, i: idx, len: 2 }); }
    for (const n of call) { out.push({ ...n }); out.push({ ...n, s: n.s + 32, i: Math.min(8, n.i + 2) }); }
    out.push({ s: 18, i: call[call.length - 1].i, len: 4 });
    let a = call[call.length - 1].i + 1; for (const s of [48, 50, 52, 56]) { a = Math.max(0, a - 1); out.push({ s, i: a, len: s === 56 ? 4 : 2 }); }
  } else if (shape === 3) {                            // sparse: a few long notes on the strong beats
    let idx = 3; for (let s = 0; s < 64; s += 8) if (s % 16 === 0 || r() < 0.4) { idx = Math.max(0, Math.min(8, idx + [-1, 1, -2, 2, 0][Math.floor(r() * 5)])); out.push({ s, i: idx, len: 6 }); }
  } else {                                             // arpeggio: eighth notes through the bar's chord, up or down
    const up = r() < 0.5;
    for (let b = 0; b < 4; b++) { const tones = chordFor(b, part).tones; for (let k = 0; k < 6; k++) { const j = up ? k : 5 - k; out.push({ s: b * 16 + k * 2, midi: fold(tones[j % 3] + 12 * Math.floor(j / 3) + 12, 60, 84), len: 2 }); } }
    return out;
  }
  return out.map(n => ({ s: n.s, midi: pitch(n.i), len: n.len }));
}

// ---------- share links ----------
const rowHex = row => parseInt(row.join(''), 2).toString(16).padStart(4, '0');
export function encodeSong() {
  return ['2', song.vibe, song.bpm, song.swing, song.key + 12, song.seed.toString(36), KITS.indexOf(song.kit),
    (song.keys ? 1 : 0) + (song.lead ? 2 : 0) + (song.bass ? 0 : 4) + (song.walk ? 8 : 0) + (song.vary ? 16 : 0), song.pat.map(rowHex).join('')].concat(song.tone === 'full' ? ['f'] : [], song.pads ? ['p' + encodePads(song.pads)] : []).join('.');
}
export function decodeSong(str) {
  try {
    const f = String(str).split('.');
    if (f[0] !== '2' || f.length < 9) return false;
    const v = VIBES.find(x => x.id === f[1]); if (!v) return false;
    const bpm = +f[2], swing = +f[3], key = +f[4] - 12, seed = parseInt(f[5], 36), kit = KITS[+f[6]], flags = +f[7], hex = f[8];
    if (!(bpm >= 50 && bpm <= 180) || !(swing >= 50 && swing <= 70) || !(key >= -12 && key <= 12) || !kit || hex.length !== 28 || !(seed > 0)) return false;
    const pat = [];
    for (let i = 0; i < 7; i++) {
      const n = parseInt(hex.slice(i * 4, i * 4 + 4), 16); if (Number.isNaN(n)) return false;
      pat.push(n.toString(2).padStart(16, '0').split('').map(Number));
    }
    Object.assign(song, { vibe: v.id, bpm, swing, key, seed, kit, keys: !!(flags & 1), lead: !!(flags & 2), bass: !(flags & 4), walk: !!(flags & 8), vary: !!(flags & 16), tone: f.slice(9).includes('f') ? 'full' : 'classic', pat, pads: decodePads(f.slice(9).find(x => x[0] === 'p')) });   // links from before the Full bass were Classic
    melodyCache = null;
    return true;
  } catch { return false; }
}

// A kept words hook: per 16th, the pad and its pitch, plus (since the word bend) its length stop.
// Hooks with any length stop use three characters a step; older two-character links still open.
function encodePads(pads) {
  const three = pads.some(e => e && e.length > 2);
  return pads.map(e => (e ? e[0].toString(36) + (e[1] + 12).toString(36) + (three ? String((e[2] || 0) + 2) : '') : three ? '000' : '00')).join('');
}
function decodePads(x) {
  if (x && x.length === 97) {
    const out = []; let any = false;
    for (let i = 0; i < 32; i++) {
      const k = parseInt(x[1 + i * 3], 36), st = parseInt(x[2 + i * 3], 36) - 12, len = parseInt(x[3 + i * 3], 10) - 2;
      if (Number.isNaN(k) || Number.isNaN(st) || Number.isNaN(len) || len < -2 || len > 2) return null;
      out.push(k ? [k, Math.max(-12, Math.min(12, st)), len] : null); if (k) any = true;
    }
    return any ? out : null;
  }
  if (!x || x.length !== 65) return null;
  const out = []; let any = false;
  for (let i = 0; i < 32; i++) {
    const k = parseInt(x[1 + i * 2], 36), st = parseInt(x[2 + i * 2], 36) - 12;
    if (Number.isNaN(k) || Number.isNaN(st)) return null;
    out.push(k ? [k, Math.max(-12, Math.min(12, st))] : null); if (k) any = true;
  }
  return any ? out : null;
}

// ---------- a beat that comes out of a voice ----------
// How someone says a word picks the kind of beat and writes its rhythm.
// Where each vibe lives: [sounds per second, pitch in Hz, how much of it is sharp]
// Where each style lives, in terms of how a phrase is said: syllables a second, how much of it
// is hissy consonants, how bright the vowels are, and how many syllables. The speaker's own
// pitch only nudges (it barely changes from phrase to phrase, so it can't be what decides).
const HOME = {
  lofi:    [2.4, 0.08, 0.012, 2], soul:  [3.0, 0.12, 0.019, 3], boombap: [3.6, 0.22, 0.016, 3], gfunk: [3.9, 0.15, 0.026, 4],
  afro:    [4.8, 0.14, 0.023, 5],  trap:  [4.2, 0.36, 0.019, 3], drill:   [5.0, 0.32, 0.014, 4],  jersey: [6.2, 0.28, 0.028, 6],
  hyphy:   [4.6, 0.25, 0.022, 4],  jazzrap: [2.8, 0.15, 0.017, 3], phonk: [4.0, 0.3, 0.015, 3],
};
const PITCH_HOME = { lofi: 130, soul: 190, boombap: 120, gfunk: 210, afro: 180, trap: 110, drill: 95, jersey: 170, hyphy: 150, jazzrap: 140, phonk: 100 };
export function beatFromVoice(v) {
  const f0 = v.pitched ? v.f0 : 140, ev = v.events && v.events.length ? v.events : [{ t: 0, kind: 'low', amp: 1, len: 0.3 }];
  const sylls = ev.filter(e => e.kind === 'low').length, bright = v.bright != null ? v.bright : 0.019;
  // a fingerprint of the phrase: the same phrase said the same way gives the same beat
  const print = Math.abs(ev.reduce((a, e, i) => a + Math.round(e.t * 1000) * (i + 7) + (e.kind === 'sharp' ? 131 * (i + 1) : 0), sylls * 977 + Math.round(bright * 1e4))) || 1;
  const jit = k => hash(print, k, 5) - 0.5;

  // 1. the kind of beat, mostly from the words
  let id = 'boombap', best = Infinity;
  for (const [k, [pace, sharp, br, sy]] of Object.entries(HOME)) {
    const d = ((v.pace - pace) / 1.4) ** 2 + ((v.sharp - sharp) / 0.1) ** 2 + ((bright - br) / 0.008) ** 2 + ((sylls - sy) / 2) ** 2
      + 0.25 * (Math.log2(f0 / PITCH_HOME[k]) / 0.6) ** 2 + 1.6 * jit(k.length + k.charCodeAt(0));
    if (d < best) { best = d; id = k; }
  }
  loadVibe(id); song.vary = true;
  const vb = vibe();

  // 2. the tempo: the gap between your sounds is a 16th, an 8th or a quarter, whichever sits nearest
  const gaps = []; for (let i = 1; i < ev.length; i++) gaps.push(ev[i].t - ev[i - 1].t);
  gaps.sort((a, b) => a - b);
  const u = gaps.length ? gaps[gaps.length >> 1] : 0.2;
  let bpm = vb.bpm, off = Infinity;
  for (const div of [8, 4, 2, 1]) { const c = 60 / (u * div), o = Math.abs(Math.log2(c / vb.bpm)); if (o < off) { off = o; bpm = c; } }
  song.bpm = Math.round(Math.max(vb.bpm * 0.8, Math.min(vb.bpm * 1.22, bpm)));

  // 3. the rhythm, row by row
  const sd = 60 / song.bpm / 4, hits = ev.map(e => ({ s: Math.round((e.t - ev[0].t) / sd), low: e.kind === 'low', amp: e.amp != null ? e.amp : 1, len: e.len || 0.2 }));
  const span = hits[hits.length - 1].s + 1, rep = span <= 4 ? 4 : span <= 8 ? 8 : 16;
  const row = () => new Array(STEPS).fill(0);
  const kick = row(), bass = row(), rim = row(), hat = row(), ohat = row();
  const lows = hits.filter(h => h.low), loud = lows.length ? lows.map(h => h.amp).sort((a, b) => a - b)[lows.length >> 1] : 1;
  for (let k = 0; k < STEPS; k += rep) hits.forEach((h, i) => {
    const pos = k + h.s; if (pos >= STEPS) return;
    if (rep < STEPS && k + rep >= STEPS && i === hits.length - 1 && hits.length > 2) return;   // last time round, leave the end open
    if (h.low) { bass[pos] = 1; if (h.amp >= loud) kick[pos] = 1; }   // every vowel is a bass note; the stressed ones also kick
    else rim[pos] = 1;
  });
  kick[0] = 1; bass[0] = 1;
  const thin = (r, max) => { for (const odd of [1, 0]) for (let i = STEPS - 1; i > 0 && r.reduce((a, b) => a + b, 0) > max; i--) if (r[i] && i % 2 === odd) r[i] = 0; };
  thin(kick, 5); thin(bass, 7); thin(rim, 4);
  // hats from how hissy the phrase is: smooth phrases get a few, hissy ones run sixteenths
  const sharpN = hits.filter(h => !h.low).length, dens = v.sharp > 0.3 || sharpN >= 4 ? 1 : v.sharp > 0.15 || sharpN >= 2 ? 2 : 4;
  for (let i = 0; i < STEPS; i += dens) hat[i] = 1;
  if (dens === 1) for (let i = 1; i < STEPS; i += 4) hat[i] = hash(print, i, 9) < 0.5 ? 0 : 1;       // let sixteenths breathe
  rim.forEach((on, i) => { if (on && dens > 1) hat[i] = 1; });
  const lastSharp = rim.lastIndexOf(1); if (lastSharp > 0 && lastSharp % 2) { ohat[lastSharp] = 1; hat[lastSharp] = 0; }
  // the snare keeps two and four, and picks up a ghost where your sharpest sound landed
  const snare = song.pat[1].slice(), firstSharp = hits.find(h => !h.low);
  if (firstSharp) { const g = (firstSharp.s + 8 + 1) % STEPS; if (!snare[g] && g % 4 !== 0) snare[g] = 1; }
  if (kick.reduce((a, b) => a + b, 0) >= 2) song.pat[0] = kick;
  if (bass.reduce((a, b) => a + b, 0) >= 2) song.pat[6] = bass;
  song.pat[1] = snare; song.pat[3] = hat; song.pat[4] = ohat;
  if (rim.some(Boolean)) song.pat[5] = rim;

  // 4. the key: near where you said it, moved by the phrase so one voice doesn't always land in one key
  const KEYSTEP = [0, 0, 2, -2, 5, -5, 3, -3];
  const near = v.pitched ? (((Math.round(69 + 12 * Math.log2(f0 / 440)) - vb.key) % 12) + 12) % 12 : 0;
  let k = near + KEYSTEP[print % KEYSTEP.length]; k = ((k % 12) + 12) % 12; song.key = k > 6 ? k - 12 : k;
  song.seed = 1 + (print % 46655);
  melodyCache = null;
  return { id, name: vb.name, bpm: shownBpm() };
}
