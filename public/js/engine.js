// engine.js — the sound. One AudioContext, a real mix bus, a sample-accurate
// clock, and instruments that read the song in song.js.
import { song, vibe, chordFor, melody, hash, bassStep, harmonyAbove, COMPS, chordInstrument, leadVoice, bassMove, hatRollAt, squeakAt, logAt, slapAt, RIDE, stabKind, feel, fillAt, songBar, sectionAt, hookMelody, hookLayer, hookKind, ROWS, STEPS } from './song.js';

let ctx = null;
const N = {};            // audio nodes by name
const kit = {};          // sample name -> AudioBuffer
const listeners = { step: [], hit: [], hook: [] };
export const on = (ev, fn) => listeners[ev].push(fn);
const emit = (ev, ...a) => { for (const fn of listeners[ev]) fn(...a); };

export const getCtx = () => ctx;
export const nodes = N;
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// A kit made of the player's own voice plugs in here (see voicekit.js). Null until they record one.
let own = null;
export const setOwnKit = k => { own = k; };
const mine = () => song.kit === 'you' && own && own.ready();
// Builds for a voice beat: when the bass, the chords and the full beat come in, how long a
// cycle runs before it breaks down, which bars get the backwards swell, and which bar of
// each four gets the chopped fill (0 for none). The first is the original.
// Bars in from the top: bass, chords, melody, the full drop. The melody now arrives by the
// second or third bar in most builds instead of waiting for the drop (Jason: get the melody
// in much earlier); only the slow burn holds it back. The first build is the one beats from
// before varied songs keep.
const ARRANGE = [
  { bass: 2, keys: 4, lead: 8, full: 8, cycle: 16, rise: [1, 3, 7], chop: 4 },
  { bass: 1, keys: 1, lead: 1, full: 4, cycle: 8, rise: [3], chop: 2 },     // straight in
  { bass: 2, keys: 1, lead: 2, full: 4, cycle: 16, rise: [3], chop: 2 },    // chords first, melody right behind
  { bass: 1, keys: 2, lead: 4, full: 8, cycle: 16, rise: [3, 7], chop: 0 }, // slow burn
  { bass: 0, keys: 2, lead: 2, full: 4, cycle: 8, rise: [], chop: 4 },      // bass from the top, no swells
  { bass: 1, keys: 1, lead: 1, full: 2, cycle: 16, rise: [1], chop: 4 },    // everything by bar three
];
let arcFrom = 0, under = 0;         // the bar a voice beat started growing from; how much real kit sits under it
export function restartArc() { arcFrom = Math.floor(Math.max(0, nextStep) / STEPS); }

// What the performance is doing right now. The hype brain writes this.
export const perf = { on: false, heat: 0, rapping: false, dropUntilStep: -1 };
// while the decks hold the phrase, the beat's own hook steps aside for them
export const decksHook = { on: false };
// while drums someone played are kept in the beat, the small fills stay out of their way
export const keptDrums = { on: false };
// the drums' tuning, in semitones: adlib's mouth on the decks turns it on a regular kit
export const drumTune = { semis: 0 };
export const tuneRatio = () => Math.pow(2, drumTune.semis / 12);

// Recent kick/snare times, so the ears can tell our own beat from a voice.
export const drumLog = [];

// ------------------------------------------------------------------ graph
function tanhCurve(drive, levels = 0) {
  const n = 2048, c = new Float32Array(n), norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    let x = (i / (n - 1)) * 2 - 1;
    let y = Math.tanh(x * drive) / norm;
    if (levels) y = Math.round(y * levels) / levels;      // bit-depth grit for the dusty kit
    c[i] = y;
  }
  return c;
}
function makeIR(seconds, damp) {
  const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, env = Math.pow(1 - t, 2.6);
      lp += ((Math.random() * 2 - 1) - lp) * (damp + (1 - damp) * (1 - t) * 0.5);
      d[i] = lp * env;
    }
  }
  return buf;
}
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };

export async function initAudio() {
  if (ctx) { if (ctx.state !== 'running') await ctx.resume().catch(() => {}); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'interactive' });

  // filters for cleaning up the low end, so the mix holds up on big speakers, not just phones
  const eq = (type, freq, q = 0.7, g = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = g; return f; };
  N.master = gain(0.37);
  N.limiter = ctx.createDynamicsCompressor();
  Object.assign(N.limiter.threshold, { value: -5 }); N.limiter.knee.value = 3; N.limiter.ratio.value = 18;
  N.limiter.attack.value = 0.002; N.limiter.release.value = 0.14;
  N.out = gain(0.9);   // after the limiter, so a little louder costs nothing in crunch
  N.analyser = ctx.createAnalyser(); N.analyser.fftSize = 1024; N.analyser.smoothingTimeConstant = 0.7;
  // the master: a dip where boxy low-mids collect, a little air on top
  N.masterMud = eq('peaking', 300, 1, -2.5); N.masterAir = eq('highshelf', 9000, 0.7, 2.5);
  // glue: a slow, gentle compressor that makes the parts sit together; then the limiter, then a
  // soft clipper that rounds off anything over the top, so the whole thing can be louder
  N.glue = ctx.createDynamicsCompressor();
  Object.assign(N.glue.threshold, { value: -18 }); N.glue.knee.value = 10; N.glue.ratio.value = 2; N.glue.attack.value = 0.03; N.glue.release.value = 0.25;
  N.glueIn = gain(1); N.glueBy = gain(0); N.glueMake = gain(1.12);
  N.clip = ctx.createWaveShaper(); N.clip.oversample = '4x';
  { const c = new Float32Array(4097), knee = 0.8, top = 0.97; for (let i = 0; i < c.length; i++) { const x = i / 2048 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); } N.clip.curve = c; }   // straight line until 0.8, then a soft shoulder
  N.preClip = gain(1);
  N.master.connect(N.masterMud).connect(N.masterAir);
  N.masterAir.connect(N.glueIn).connect(N.glue).connect(N.glueMake).connect(N.limiter);
  N.masterAir.connect(N.glueBy).connect(N.limiter);
  N.limiter.connect(N.preClip).connect(N.clip).connect(N.out).connect(ctx.destination);
  N.out.connect(N.analyser);

  N.beat = gain(1);                        // everything that is "the beat"
  N.beat.connect(N.master);

  // drums: saturation -> tone -> glue
  N.drums = gain(0.95);
  N.drumSat = ctx.createWaveShaper(); N.drumSat.oversample = '2x';
  N.drumTone = ctx.createBiquadFilter(); N.drumTone.type = 'lowpass'; N.drumTone.frequency.value = 16000; N.drumTone.Q.value = 0.4;
  N.drumComp = ctx.createDynamicsCompressor();
  N.drumComp.threshold.value = -16; N.drumComp.knee.value = 8; N.drumComp.ratio.value = 3.5;
  N.drumComp.attack.value = 0.012; N.drumComp.release.value = 0.16;
  N.drumOut = gain(1.1);
  N.drumLow = eq('highpass', 32);                // rumble nobody hears but every speaker spends power on
  N.drums.connect(N.drumLow).connect(N.drumSat).connect(N.drumTone).connect(N.drumComp).connect(N.drumOut).connect(N.beat);
  // punch: a hard-squashed copy of the drums blended in underneath, so they hit fuller
  N.par = ctx.createDynamicsCompressor();
  Object.assign(N.par.threshold, { value: -30 }); N.par.knee.value = 0; N.par.ratio.value = 12; N.par.attack.value = 0.003; N.par.release.value = 0.08;
  N.parOut = gain(0); N.drumTone.connect(N.par).connect(N.parOut).connect(N.beat);
  // spread: hats a little left and right of each other, the clap doubled out to the sides
  N.hatL = ctx.createStereoPanner(); N.hatL.pan.value = -0.28; N.hatL.connect(N.drums);
  N.hatR = ctx.createStereoPanner(); N.hatR.pan.value = 0.28; N.hatR.connect(N.drums);
  N.clapWide = gain(0.4); { const d = ctx.createDelay(0.05), p = ctx.createStereoPanner(); d.delayTime.value = 0.014; p.pan.value = 0.7; N.clapWide.connect(d).connect(p).connect(N.drums); }

  // music: sidechain duck -> filter that opens with heat
  N.music = gain(1.05);
  N.duck = gain(1);
  N.musicFilter = ctx.createBiquadFilter(); N.musicFilter.type = 'lowpass'; N.musicFilter.frequency.value = 16000; N.musicFilter.Q.value = 0.5;
  N.musicLow = eq('highpass', 170);              // chords and lead leave the bottom to the kick and bass
  N.music.connect(N.duck).connect(N.musicFilter).connect(N.musicLow).connect(N.beat);
  // Full sound: a chorus spreads the chords and lead out to the sides (two short, slowly
  // wobbling delays, one panned each way); the kick, bass and voices stay in the middle.
  N.chorus = gain(0); N.musicLow.connect(N.chorus);
  for (const [ms, rate, pan] of [[13, 0.31, -0.85], [19, 0.43, 0.85]]) {
    const d = ctx.createDelay(0.05), lfo = ctx.createOscillator(), depth = gain(0.0025), p = ctx.createStereoPanner();
    d.delayTime.value = ms / 1000; lfo.frequency.value = rate; lfo.connect(depth).connect(d.delayTime); lfo.start();
    p.pan.value = pan; N.chorus.connect(d).connect(p).connect(N.beat);
  }
  N.lead = gain(1); N.lead.connect(N.music);
  // the chords drift slowly left and right
  // Lo-Fi's chords also run through a slow tape wobble: a very short delay whose length drifts.
  // At rest it is no delay at all, so every other style passes through untouched.
  N.keys = gain(1); N.keysPan = ctx.createStereoPanner(); N.tape = ctx.createDelay(0.05); N.tape.delayTime.value = 0; N.keys.connect(N.tape).connect(N.keysPan).connect(N.music);
  { const lfo = ctx.createOscillator(); lfo.frequency.value = 0.55; N.tapeDepth = gain(0); lfo.connect(N.tapeDepth).connect(N.tape.delayTime); lfo.start(); }
  { const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; N.keysPanDepth = gain(0); lfo.connect(N.keysPanDepth).connect(N.keysPan.pan); lfo.start(); }
  // and an echo on the lead, a dotted eighth long, kept out of the lows and the highs
  N.echo = gain(0); N.echoDelay = ctx.createDelay(2); N.echoFb = gain(0.32);
  const eLp = eq('lowpass', 2200), eHp = eq('highpass', 350), ePan = ctx.createStereoPanner(); ePan.pan.value = 0.3;
  N.lead.connect(N.echo).connect(N.echoDelay).connect(eLp).connect(eHp).connect(N.echoFb).connect(N.echoDelay);
  eHp.connect(ePan).connect(N.music);

  // bass: its own saturation so an 808 still reads on a phone speaker
  N.bass = gain(0.42);
  N.bassSat = ctx.createWaveShaper(); N.bassSat.curve = tanhCurve(1.15); N.bassSat.oversample = '2x';
  N.bassDuck = gain(1);
  N.bassLow = eq('highpass', 30); N.bassMud = eq('peaking', 230, 1.1, -3.5);    // no sub-rumble, and less boom where it muddies
  N.bass.connect(N.bassSat).connect(N.bassLow).connect(N.bassMud).connect(N.bassDuck).connect(N.beat);
  // weight: a driven, band-limited copy of the bass, so its harmonics (150-500 Hz) carry the
  // line on speakers that can't play the low notes themselves
  { const sh = ctx.createWaveShaper(); sh.curve = tanhCurve(2.2); sh.oversample = '4x'; const hp = eq('highpass', 180, 0.7), lp = eq('lowpass', 420, 0.7);
    N.bassHarm = gain(0); N.bass.connect(sh).connect(hp).connect(lp).connect(N.bassHarm).connect(N.bassDuck); }

  // reverb send
  // space: the old reverb was plain noise; the new one has a short gap before it (so the dry
  // note stays clear), early reflections like walls, and a smooth tail that darkens as it fades.
  // Its size follows the style. Kept out of the low end so it adds space, not mud.
  N.rev = gain(1); N.revLow = eq('highpass', 300);
  N.hall = ctx.createConvolver(); N.hall.buffer = makeHall(1.8); hallFor = '';
  N.revOut = gain(0); N.rev.connect(N.hall).connect(N.revLow).connect(N.revOut).connect(N.beat);
  N.revOldConv = ctx.createConvolver(); N.revOldConv.buffer = makeIR(1.7, 0.35);
  N.revOld = gain(0.9); N.rev.connect(N.revOldConv).connect(eq('highpass', 300)).connect(N.revOld).connect(N.beat);
  N.room = ctx.createConvolver(); N.room.buffer = makeHall(0.42, 0.006); N.roomOut = gain(0);
  N.roomIn = gain(1); N.roomIn.connect(N.room).connect(eq('highpass', 250)).connect(N.roomOut).connect(N.drumOut);
  N.musicSend = gain(0.16); N.musicLow.connect(N.musicSend).connect(N.rev);
  N.leadSend = gain(0.3); N.lead.connect(N.leadSend).connect(N.rev);
  N.drumSend = gain(0.05); N.drumOut.connect(N.drumSend).connect(N.rev);

  // the signature sounds that are drums of their own (squeak, log drum, shaker, ride)
  N.sig = gain(1); N.sig.connect(N.beat); N.sigSend = gain(0.1); N.sig.connect(N.sigSend).connect(N.rev);

  // the hype man's own bus: never ducked, never filtered
  N.hype = gain(1); N.hypeLow = eq('highpass', 110); N.hype.connect(N.hypeLow).connect(N.master);
  N.hypeSend = gain(0.12); N.hype.connect(N.hypeSend).connect(N.rev);

  // vinyl crackle bed
  N.crackle = gain(0); N.crackle.connect(N.beat);
  startCrackle();

  applyKit(); applyMix();
  loadKit();
  startTimer();
  return ctx;
}

const KIT_FILES = ['kick', 'deep', 'snare', 'clap', 'hat', 'ohat', 'rim', 'keys_48', 'keys_60', 'keys_72'];
let kitPromise = null;
export function loadKit() {
  if (kitPromise) return kitPromise;
  kitPromise = Promise.all(KIT_FILES.map(async name => {
    try {
      const r = await fetch(`audio/kit/${name}.wav`); if (!r.ok) return;
      kit[name] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch { /* synth fallback covers it */ }
  }));
  return kitPromise;
}

let hallFor = '';
// A reverb tail: a gap before it starts, a handful of early reflections, then decorrelated
// stereo noise that decays and loses its highs as it goes.
function makeHall(seconds, pre = 0.02) {
  const sr = ctx.sampleRate, len = Math.floor(sr * (seconds + pre)), buf = ctx.createBuffer(2, len, sr), p0 = Math.floor(pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let lp = 0, seed = 1234 + ch * 777;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let k = 0; k < 9; k++) { const at = p0 + Math.floor((0.004 + k * 0.0075 + rnd() * 0.003) * sr); if (at < len) d[at] += (0.5 - k * 0.04) * (rnd() > 0 ? 1 : -1); }
    for (let i = p0; i < len; i++) {
      const t = (i - p0) / (len - p0), env = Math.exp(-6.9 * t) * Math.min(1, (i - p0) / (0.012 * sr));
      lp += (rnd() - lp) * (0.85 - 0.7 * t);
      d[i] += lp * env * 0.6;
    }
  }
  return buf;
}
const HALL = { lofi: 1.4, soul: 1.9, boombap: 1.3, gfunk: 2.2, afro: 1.7, trap: 2.4, drill: 2.0, jersey: 1.2, hyphy: 1.3, jazzrap: 1.6, phonk: 2.2 };
const KIT_FX = {
  clean: { drive: 1.6, levels: 0, tone: 16000, rate: 1, crackle: 0 },
  dusty: { drive: 2.6, levels: 96, tone: 7800, rate: 0.94, crackle: 0.5 },
  crunch: { drive: 4.2, levels: 40, tone: 11000, rate: 1.03, crackle: 0 },
  you: { drive: 1.8, levels: 0, tone: 16000, rate: 1, crackle: 0 },
};
const DUSTY = { boombap: true, lofi: true };
export function applyKit() {
  if (!ctx) return;
  if (hallFor !== song.vibe) { hallFor = song.vibe; N.hall.buffer = makeHall(HALL[song.vibe] || 1.7); }
  const k = KIT_FX[song.kit] || KIT_FX.clean, t = ctx.currentTime;
  N.drumSat.curve = tanhCurve(k.drive, k.levels);
  N.drumTone.frequency.setTargetAtTime(k.tone, t, 0.05);
  const dust = (vibe().crackle || song.kit === 'dusty') ? k.crackle * 0.6 + (vibe().crackle ? 0.3 : 0) : 0;
  N.crackle.gain.setTargetAtTime(Math.max(dust, song.tone === 'full' && DUSTY[song.vibe] ? 0.2 : 0), t, 0.2);   // Boom Bap and Lo-Fi are dusty whatever the kit
}

function startCrackle() {
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.012;
  for (let k = 0; k < 70; k++) {                       // pops
    const at = Math.floor(Math.random() * (len - 200)), a = 0.15 + Math.random() * 0.5;
    for (let j = 0; j < 60; j++) d[at + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / 9);
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2800; bp.Q.value = 0.4;
  src.connect(bp).connect(N.crackle); src.start();
}

// ------------------------------------------------------------------ clock
let nextStep = 0, nextTime = 0, playing = false, timer = null;
// Mix stages, each switchable at /testdj?mix so Jason can hear what each one does.
export const mix = { duck: true, bed: true, pan: true, space: true, room: true, punch: true, spread: true, weight: true, master: true };
export function applyMix() {
  if (!ctx) return;
  const t = ctx.currentTime, on = (k, v, off = 0) => (mix[k] ? v : off), set = (p, v) => p.setTargetAtTime(v, t, 0.04);
  set(N.keysPanDepth.gain, on('pan', 0.45));
  set(N.revOut.gain, on('space', 0.75, 0)); set(N.revOld.gain, on('space', 0, 0.9));
  set(N.roomOut.gain, on('room', 0.55));
  set(N.parOut.gain, on('punch', 0.32));
  set(N.bassHarm.gain, on('weight', 0.09));
  set(N.glueIn.gain, on('master', 1, 0)); set(N.glueBy.gain, on('master', 0, 1));
}
export const isPlaying = () => playing;
export const stepDur = () => 60 / song.bpm / 4;
const swingOffset = () => ((song.swing - 50) / 50) * stepDur();

// absolute step position (float) at an audio time
export const posAt = t => nextStep + (t - nextTime) / stepDur();
// time of the next grid line at or after t. div is in 16th steps (2 = 8th note)
export function nextGrid(t, div = 2) {
  const pos = posAt(t), g = Math.ceil(pos / div - 1e-6) * div;
  return nextTime + (g - nextStep) * stepDur() + (g % 2 ? swingOffset() : 0);
}
export const timeOfStep = abs => nextTime + (abs - nextStep) * stepDur();

function startTimer() {
  if (timer) return;
  // A worker keeps ticking when the tab is in the background; setInterval does not.
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' })));
    w.onmessage = tick; timer = w;
  } catch { timer = setInterval(tick, 25); }
}
function tick() {
  if (!playing || !ctx) return;
  const ahead = ctx.currentTime + 0.13;
  let guard = 0;
  while (nextTime < ahead && guard++ < 64) {
    if (endStep >= 0 && nextStep >= endStep) { playing = false; endStep = -1; return; }   // a clip asked to end here
    if (nextTime > ctx.currentTime - 0.05) scheduleStep(nextStep, nextTime);
    nextTime += stepDur(); nextStep++;
  }
}
// Play picks up where a pause left off; after a stop it starts from the top.
let paused = false, endStep = -1, clip = false;           // clip: the beat is running for a clip, eight bars of verse into eight of hook
// For the clip: start at an exact audio time, a voice beat straight at its drop (crash, kit,
// melody and the whole phrase on bar one), and stop scheduling before a given step.
export function playAt(time, { drop = false } = {}) {
  if (!ctx) return;
  const A = ARRANGE[song.vary ? song.seed % ARRANGE.length : 0];
  nextStep = 0; arcFrom = drop ? -A.full : 0; endStep = -1; clip = true;
  nextTime = time; playing = true; paused = false; lastBass = null; startTimer(); tick();
}
export function endAt(abs) { endStep = abs; }
export const stepAt = t => Math.round(posAt(t));
// adlib's own hits (not the person's): the clip's count-in and its last kick and crash
export function adlibHit(r, t, vel) { drum(r, t, vel); }
export function lastHit(t) { drum(0, t, 1); crash(t, 0.7); }
export const isPaused = () => paused;
export function play() {
  if (!ctx || playing) return;
  if (!paused) { nextStep = 0; arcFrom = 0; } clip = false;
  nextTime = ctx.currentTime + 0.06; playing = true; paused = false; lastBass = null; tick();
}
export function pause() {
  if (!playing) return;
  playing = false; paused = true;
  if (ctx) { const t = ctx.currentTime; N.beat.gain.cancelScheduledValues(t); N.beat.gain.setValueAtTime(1, t); }
}
export function stop() {
  playing = false; paused = false;
  if (ctx) { const t = ctx.currentTime; N.beat.gain.cancelScheduledValues(t); N.beat.gain.setValueAtTime(1, t); }
}

// The phrase coming back as the hook; the picture listens for it
function hook(t, o) { own.tag(t, o); emit('hook', t, o || {}); }
// Everything you hear, as a stream a clip can record
let clipDest = null;
export function clipAudio() {
  if (!ctx) return null;
  if (!clipDest) { clipDest = ctx.createMediaStreamDestination(); N.out.connect(clipDest); }
  return clipDest.stream;
}

// ------------------------------------------------------------------ step
const HAT_ACC = [1, 0.42, 0.7, 0.42], DRILL_ACC = [1, 0.4, 0.5, 0.95, 0.4, 0.5, 0.9, 0.45];   // Drill leans on every third 16th
function scheduleStep(abs, time) {
  const s = abs % STEPS, bar = Math.floor(abs / STEPS), b4 = bar % 4, v = vibe(), sd = stepDur();
  const t = time + (s % 2 ? swingOffset() : 0);
  emit('step', abs, t);

  { const full = song.tone === 'full', at = ctx.currentTime;
    N.chorus.gain.setTargetAtTime(full ? 0.5 : 0, at, 0.05); N.echo.gain.setTargetAtTime(full ? 0.24 : 0, at, 0.05);
    N.echoDelay.delayTime.setTargetAtTime(Math.min(1.9, sd * 3), at, 0.05);
    const wob = full && v.id === 'lofi'; N.tape.delayTime.setTargetAtTime(wob ? 0.006 : 0, at, 0.1); N.tapeDepth.gain.setTargetAtTime(wob ? 0.0022 : 0, at, 0.1); }
  const heat = perf.on ? perf.heat : 0;
  // punchline space: at the end of every 4th bar, when it is hot, the drums step back
  const dropping = perf.on && heat > 55 && b4 === 3 && s >= 14;
  const landing = perf.on && heat > 55 && b4 === 0 && s === 0 && bar > 0;
  const fill = b4 === 3;

  // A beat made of your voice grows instead of looping: two bars of just you, then the
  // bass, then the keys, then on bar nine the real kit drops in underneath and the
  // melody arrives. Every sixteen bars after that it breaks back down to just you.
  // How it builds depends on the beat (beats made before this keep the original build).
  const you = mine(), ab = you ? bar - arcFrom : 0, A = ARRANGE[song.vary ? song.seed % ARRANGE.length : 0];
  const bassIn = !you || ab >= A.bass, keysIn = !you || ab >= A.keys, leadIn = !you || ab >= A.lead, fullIn = !you || ab >= A.full;
  const bare = you && ab >= A.full && (ab - A.full) % A.cycle === A.cycle - 1;   // the breakdown bar
  // the real kit creeps in under your voice once the bass is in, then sits fuller after the drop
  under = !you || bare ? 0 : fullIn ? 0.6 : bassIn && ab > 0 ? 0.28 : 0;
  // Fills (Full only), counted from the first four-bar line after the build is done. They work
  // around what was already there: nothing on the breakdown bar, under the chopped turn or in the punchline space.
  const full = song.tone === 'full', n = full ? songBar(bar - (you ? Math.ceil((arcFrom + A.full) / 4) * 4 : 0), clip) : -1;
  // Verse and hook: in the hook the chords start somewhere else, the melody is another line, and
  // one more layer joins. The verse holds the melody and the chord bed back a little, so the lift
  // comes from the hook having room rather than from being louder.
  const sec = sectionAt(n), part = sec.part, inHook = part === 'hook', layer = inHook && !bare ? hookLayer() : '', open = layer === 'open';
  const leadVel = !full ? 1 : inHook ? 0.95 : 0.8, bedLvl = !full ? 1 : inHook ? 1 : 0.85;
  const chopping = you && s >= 12 && keysIn && A.chop && b4 === A.chop - 1 && !bare;
  const fl = bare ? null : fillAt(n, keptDrums.on), out = !!(fl && fl.drop && s >= 8);
  const last = s === 0 && n > 0 && abs > 0 ? fillAt(n - 1, keptDrums.on) : null;                       // did the bar before lead into this one?
  if (fl && fl.size === 'small' && you && keysIn && A.chop === 4) fl.hits = [];              // the chop is this bar's fill
  if (you) {
    // Your phrase is the hook. Whole at the top and alone in the breakdown. In between it
    // comes back on the one every four bars: whole when the keys arrive and on the first
    // drop, then trading front half and whole. It stays out while someone is rapping.
    // a hook you played on the pads and kept takes the place of adlib's
    if (song.pads && own.pad) { if (!decksHook.on) { const e = song.pads[abs % 32]; if (e) own.pad(e[0] - 1, t, e[1], e[2]); } }
    else if (s === 0 && !decksHook.on) {
      const c = ab >= A.full ? (ab - A.full) % A.cycle : -1;
      if (ab === 0 || bare) hook(t);
      else if (!perf.on && inHook) { if (sec.at % 2 === 0) hook(t, { gain: sec.at ? 0.56 : 0.8, half: sec.at % 4 === 2, wet: sec.at > 0, sd }); }   // twice as often in the hook
      else if (!perf.on) {
        if (ab === A.full) hook(t, { gain: 0.8 });
        else if (ab === A.keys || c === 8) hook(t, { gain: 0.56, wet: true, sd });
        else if (c === 4 || c === 12) hook(t, { gain: 0.56, half: true, wet: true, sd });
      }
    }
    if (s === 0 && ab >= A.full && (ab - A.full) % A.cycle === 0) { crash(t, 0.55); if (kit.deep) sample('deep', t, 0.75, 1, N.drums); }   // the drop
    if (s === 8 && (A.rise.includes(ab) || (bare && A.rise.length))) own.riser(time + 8 * sd, 8 * sd);   // backwards into the change
    if (chopping) own.chop(t, s - 12, sd);          // chopped into the turn
    // a snare run into the drop, so the wait builds instead of just sitting there
    if (ab === A.full - 1 && s >= 8 && (s >= 12 || s % 2 === 0)) drum(1, t, 0.35 + (s - 8) * 0.06);
    // in Full, a soft bed under the phrase before the chords come in, so the top isn't empty
    if (s === 0 && !keysIn && ab > 0 && song.tone === 'full' && mix.bed) pad(chordFor(bar).pad, t, STEPS * sd, 0.4);
  }

  // The style's own sound comes in with the build: never in a voice beat's first bar, never in the breakdown
  const sig = song.tone === 'full' && !bare && !dropping && !out && (!you || (ab > 0 && leadIn));

  // ---- drums
  let hr = sig ? hatRollAt(bar, open) : null; if (hr && fl && hr.to > 8) hr = null;       // one roll at a time
  if (hr) for (const [x, vel, semis] of hr.hits) if (Math.floor(x) === s) tuned(3, t + (x - s) * spanOf(s), vel, semis);
  for (let r = 0; r < 6; r++) {
    let hit = song.pat[r][s];
    if (r === 1 && fill && s === 15 && !hit && !(fl && fl.hits.length) && song.pat[1].some(Boolean) && hash(bar, 15, song.seed) < 0.45) hit = 0.55;   // ghost snare into the turn
    if (r === 3 && !hit && heat > 75 && song.pat[3].some(Boolean) && s % 2) hit = 0.3;                                        // hats fill in when it is hot
    if (r === 4 && !hit && heat > 60 && fill && s === 14) hit = 0.8;
    if (!hit) continue;
    if ((dropping && r !== 4) || out) continue;
    if (r === 3 && hr && s >= hr.from && s < hr.to) continue;                       // the roll has these
    let vel = hit === 1 ? 1 : hit;
    let when = t;
    if (r === 0) vel *= s % 8 === 0 ? 1 : 0.86;
    if (r === 1 && v.lazy) when += song.tone === 'full' && DUSTY[v.id] ? 0.013 : 0.007;   // the dusty two sit further back
    if (r === 3 && song.tone === 'full' && DUSTY[v.id] && s % 4 === 2) when += 0.007;       // and their hats limp
    if (r === 3) { vel *= (song.tone === 'full' && v.id === 'drill' ? DRILL_ACC[s % 8] : HAT_ACC[s % 4]) * (full ? 1 : 0.9 + Math.random() * 0.2); if (!full) when += (Math.random() - 0.5) * 0.006; }
    if (r === 5) { vel *= 0.75; if (!full) when += (Math.random() - 0.5) * 0.006; }
    if (full) { const f = feel(bar, s, r); when += f.late; vel *= f.vel; }                  // seeded, so a link has the same hands on it
    drum(r, when, vel);
    // hat rolls
    if (r === 3 && v.rolls && song.pat[3][s] && !(fl && fl.hits.length && s >= 12)) {
      const roll = hash(bar % 4, s, song.seed + 5), chance = 0.1 + heat / 220;
      if (roll < chance) {
        const n = roll < chance / 3 ? 3 : 2;
        for (let k = 1; k < n; k++) drum(3, t + (sd * k) / n, 0.35 + 0.2 * (k / n));
      }
    }
  }
  if (fl && !dropping && !chopping) for (const [x, row, vel, semis] of fl.hits) if (Math.floor(x) === s) {
    if (x === s && typeof row === 'number' && song.pat[row][s] && !out) continue;              // the pattern has this one already
    fillHit(row, t + (x - s) * spanOf(s), vel, semis, bar, part);
  }
  if (fl && fl.swell && s === 8) swell(time + 8 * sd, 8 * sd);
  const turning = n > 0 && s === 0 && (sec.at === 0);
  if ((turning || (last && last.swell)) && !landing && !(you && (ab - A.full) % A.cycle === 0)) crash(t, turning ? 0.5 : 0.4);
  if (landing) { crash(t, 0.5); if (kit.deep) sample('deep', t, 0.7, 1, N.drums); }

  // ---- bass
  if (song.bass && song.pat[6][s] && !dropping && !out) {
    let len = 1; while (len < 8 && !song.pat[6][(s + len) % STEPS]) len++;
    if (fl && fl.drop) len = Math.min(len, 8 - s);                                   // let go in time for the drop-out
    const ch = chordFor(bar, part), is808 = v.bass === '808';
    if (you) { if (bassIn && !bare) own.note((is808 ? ch.bass808 + 12 : ch.bassRound) + bassStep(bar, s, false, part), t, Math.min(len, 4) * sd, 'bass'); }
    else if (song.tone === 'full') fullBass(v.id, (is808 ? ch.bass808 : ch.bassRound) + bassStep(bar, s, is808, part), t, (is808 ? len : Math.min(len, 3)) * sd, v.glide, bassMove(bar, s));
    else if (is808) bass808(ch.bass808 + bassStep(bar, s, true), t, len * sd, 1, v.glide);
    else bassRound(ch.bassRound + bassStep(bar, s, false), t, Math.min(len, 3) * sd, v.glide);
  }

  // ---- keys
  if (song.keys && keysIn && !bare) {
    const ch = chordFor(bar, part);
    const comp = compFor(v);
    const inst = chordInstrument();
    for (const [cs, len, vel] of comp) if (cs === s) ch.keys.forEach((m, i) => inst === 'piano' ? key(m, t + i * 0.012, len * sd, vel * (i === 3 ? 0.7 : 1), N.keys) : chordNote(inst, m, t + (inst === 'pluck' ? i * 0.018 : 0), len * sd, vel * (i === 3 ? 0.7 : 1)));
    // the pad: three styles always had one; in Full every style gets a soft bed under the chords
    if (s === 0 && (v.pad || (song.tone === 'full' && mix.bed))) pad(ch.pad, t, STEPS * sd, (v.pad ? 1 : 0.65) * bedLvl);
    if (s === 0 && layer === 'pad') pad(ch.pad.map(m => m + 12), t, STEPS * sd, 0.45);        // the hook's layer: the pad again, an octave up
    if (s === 0 && layer === 'strings') strings(ch.keys.slice(0, 3).map(m => m + 12), t, STEPS * sd);
  }

  if (sig) signature(v.id, bar, s, t, sd, you, part, open);

  // ---- lead (4-bar line)
  if (song.lead && leadIn && !bare) {
    const at = b4 * STEPS + s;
    const lv = leadVoice(), worm = isWorm(lv) && song.tone === 'full' && !mine(), line = inHook ? hookMelody() : melody();
    for (const n of line) if (n.s === at) {
      // a worm is one voice that slides: hold each note until the next one (up to six 16ths) so there is something to slide from
      if (worm) { let gap = 64 - n.s + (line[0] ? line[0].s : 0); for (const m of line) if (m.s > n.s && m.s - n.s < gap) gap = m.s - n.s; lead(n.midi, t, Math.max(n.len, Math.min(gap, 6)) * sd, lv, leadVel); continue; }
      lead(n.midi, t, n.len * sd, lv, leadVel);
      // Full sound: a harmony a third above, in the key, on the longer notes and through the
      // last bar of each phrase, so it lifts in the right places instead of all the time
      if (song.tone === 'full' && !mine() && (n.len >= 3 || b4 === 3 || (inHook && hookKind() === 'lifted'))) lead(harmonyAbove(n.midi), t, n.len * sd, lv, 0.45 * leadVel);
    }
  }
}

// how long this 16th really lasts, with the swing in it (for hits that fall between steps)
const spanOf = s => stepDur() + (s % 2 ? -swingOffset() : swingOffset());

// ------------------------------------------------------------------ signature sounds
// What makes a style that style in two seconds. Slides, rolls, the cowbell lead, the upright and
// the dust live with their instruments; the ones that are extra parts are played from here.
function signature(id, bar, s, t, sd, you, part, open) {
  const ch = chordFor(bar, part), b4 = bar % 4;
  if (id === 'jersey') {
    if (song.bass || song.pat[0].some(Boolean)) { const q = squeakAt(bar); if (s === q) squeak(t, 1, false); if (s === q + 1) squeak(t, 0.8, true); if (open && s === (q + 8) % 16) squeak(t, 0.8, false); if (open && s === (q + 9) % 16) squeak(t, 0.65, true); }
    // your voice, stabbed on the off-beats, in the bars your phrase leaves open
    if (you && own.stab && !song.pads && !decksHook.on && !perf.on && b4 % 2 === 1 && s % 4 === 2 && hash(b4 * 16 + s, song.seed, 71) < 0.6) own.stab(ch.root + (s > 8 ? 7 : 0), t, Math.min(0.13, sd), s > 8 ? 1 : 0);
  } else if (id === 'soul') {
    if (!song.keys) return;
    if (you) {
      // chipmunk soul: the phrase sped up and cut on the chord rhythm, behind the beat, in the bars it isn't being said
      if (!own.chip || song.pads || decksHook.on || b4 % 2 === 0) return;
      const comp = compFor(vibe()); comp.forEach(([cs, len, vel], i) => { if (cs === s) own.chip(t, (bar >> 1) * comp.length + i, len * sd * 0.92, vel); });
    } else if (s === 0 && (open || b4 === 0 || chordFor(bar - 1, part).deg !== ch.deg)) stab(stabKind(), ch.keys.slice(0, 3), t, Math.min(0.9, sd * 5));
    else if (open && s === 10) stab(stabKind(), ch.keys.slice(0, 3), t, sd * 2);
  } else if (id === 'afro') {
    shaker(t, SHAKE[s % 4] * (open ? 1.25 : 1));
    if (open && s % 8 === 5) logDrum(t, ch.bassRound + 24, 0.55);
    const o = song.bass ? logAt(bar, s) : null; if (o !== null) logDrum(t, ch.bassRound + 12 + o, 1);
  } else if (id === 'hyphy') {
    if (song.bass && slapAt(bar, s, open)) slap(t, ch.bass808 + 12, song.pat[6][s] ? 0.45 : 1);      // on top of a bass note it only adds the bite
  } else if (id === 'jazzrap') {
    if (RIDE[s]) ride(t, RIDE[s] * (open ? 1.35 : 1)); else if (open && s % 4 === 2) ride(t, 0.4);
  }
}
const SHAKE = [1, 0.38, 0.62, 0.45];
const compFor = v => (song.vary ? (COMPS[v.id] || [v.comp])[Math.floor(song.seed / 7) % (COMPS[v.id] || [v.comp]).length] : v.comp);
// one hit of a fill: a drum row, or one of the signature drums (which light the pad nearest them)
function fillHit(row, t, vel, semis, bar, part) {
  if (typeof row === 'number') return tuned(row, t, vel, semis);
  if (row === 'log') { emit('hit', 5, t, vel, false); logDrum(t, chordFor(bar, part).bassRound + 12 + semis, vel); }
  else { emit('hit', 3, t, vel, false); row === 'ride' ? ride(t, vel) : shaker(t, vel); }
}
// a swell into the next bar: noise that grows and opens, cut dead on the line
let swellBuf = null;
function swell(tEnd, len) {
  if (!swellBuf) { const sr = ctx.sampleRate, d = (swellBuf = ctx.createBuffer(1, sr, sr)).getChannelData(0), rnd = lcg(5151); for (let i = 0; i < d.length; i++) d[i] = rnd(); }
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = gain(0), t = tEnd - len;
  src.buffer = swellBuf; src.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.setValueAtTime(1200, t); bp.frequency.exponentialRampToValueAtTime(5200, tEnd);
  g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(0.11, tEnd - 0.012); g.gain.linearRampToValueAtTime(0, tEnd);
  src.connect(bp).connect(g).connect(N.sig); src.start(t); src.stop(tEnd + 0.01);
}
// the bed squeak: a quick narrow chirp, gliding up, then its answer gliding down
function squeak(t, vel, down) {
  const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = gain(0), a = down ? 1180 : 760, b = down ? 700 : 1240;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + 0.075);
  bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(a * 1.6, t); bp.frequency.exponentialRampToValueAtTime(b * 1.6, t + 0.075);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.21 * vel, t + 0.012); g.gain.setValueAtTime(0.21 * vel, t + 0.06); g.gain.linearRampToValueAtTime(0, t + 0.095);
  o.connect(bp).connect(g).connect(N.sig); o.start(t); o.stop(t + 0.11);
}
// the log drum: a pitched sine that drops fast onto its note, with a soft knock
function logDrum(t, midi, vel) {
  const f = mtof(midi), o = ctx.createOscillator(), g = gain(0), n = ctx.createBufferSource(), nf = eq2('bandpass', 520, 1.4), ng = gain(0);
  o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  n.buffer = bassNoise(); ng.gain.setValueAtTime(0.25 * vel, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  o.connect(g).connect(N.sig); n.connect(nf).connect(ng).connect(N.sig); o.start(t); o.stop(t + 0.26); n.start(t); n.stop(t + 0.04);
}
// The shaker and the ride are drawn once into small buffers, so a hit costs one player and a gain
let shakeBuf = null, rideBuf = null;
const lcg = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
function shaker(t, vel) {
  if (!shakeBuf) {
    const sr = ctx.sampleRate, d = (shakeBuf = ctx.createBuffer(1, Math.round(sr * 0.075), sr)).getChannelData(0), rnd = lcg(4242);
    for (let i = 0; i < d.length; i++) { const x = i / sr; d[i] = rnd() * Math.min(1, x / 0.016) * Math.exp(-Math.max(0, x - 0.016) * 75); }
  }
  bufHit(shakeBuf, t, 0.13 * vel, 1, 'highpass', 5200);
}
function ride(t, vel) {
  if (!rideBuf) {
    const sr = ctx.sampleRate, d = (rideBuf = ctx.createBuffer(1, Math.round(sr * 0.9), sr)).getChannelData(0), rnd = lcg(9191);
    const parts = [[2870, 1, 4], [3610, 0.7, 5], [4440, 0.8, 6], [5320, 0.6, 7], [6730, 0.5, 9], [8150, 0.35, 12]];      // an uneven stack of partials: metal, not a note
    for (let i = 0; i < d.length; i++) { const x = i / sr; let y = rnd() * (0.5 * Math.exp(-x * 60) + 0.16 * Math.exp(-x * 7)); for (const [f, a, k] of parts) y += 0.2 * a * Math.sin(2 * Math.PI * f * x) * Math.exp(-x * k); d[i] = y * Math.min(1, x / 0.001); }
  }
  bufHit(rideBuf, t, 0.075 * vel, 1, 'highpass', 2400);
}
function bufHit(buf, t, level, rate, type, freq) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(level);
  src.buffer = buf; src.playbackRate.value = rate; f.type = type; f.frequency.value = freq; src.connect(f).connect(g).connect(N.sig); src.start(t);
}
// the hyphy slap: two buzzy saws apart, a filter that snaps shut, gone in a tenth of a second
function slap(t, midi, vel = 1) {
  const f = mtof(midi), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = gain(0);
  lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(420, t + 0.09); hp.type = 'highpass'; hp.frequency.value = 90;
  for (const d of [-18, 18]) { const o = osc('sawtooth', f, t); o.detune.value = d; o.connect(gain(0.4)).connect(lp); o.start(t); o.stop(t + 0.14); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.62 * vel, t + 0.003); g.gain.setValueAtTime(0.62 * vel, t + 0.045); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  lp.connect(hp).connect(g).connect(N.bass);
}
// the hook's strings: one held chord above everything, slow in and slow out, dark enough to sit behind
function strings(midis, t, dur) {
  const lp = ctx.createBiquadFilter(), g = gain(0), level = 0.05;
  lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 0.5;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + Math.min(0.5, dur * 0.3)); g.gain.setValueAtTime(level, t + dur - 0.15); g.gain.linearRampToValueAtTime(0, t + dur + 0.3);
  for (const m of midis) for (const d of [-8, 8]) { const o = osc('sawtooth', mtof(m), t); o.detune.value = d; o.connect(gain(0.5)).connect(lp); o.start(t); o.stop(t + dur + 0.35); }
  lp.connect(g).connect(N.keys);
}
// Soul's stab on a chord change: warm strings, or a small muted horn section
function stab(kind, midis, t, dur) {
  const lp = ctx.createBiquadFilter(), g = gain(0), horn = kind === 'horn', level = horn ? 0.075 : 0.06;
  lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(horn ? 700 : 1100, t); lp.frequency.linearRampToValueAtTime(horn ? 1700 : 1900, t + 0.06); lp.frequency.setTargetAtTime(900, t + 0.1, 0.25);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + (horn ? 0.025 : 0.05)); g.gain.setTargetAtTime(level * 0.55, t + 0.08, 0.15); g.gain.setTargetAtTime(0, t + dur, 0.08);
  for (const m of midis) for (const [w, d, l] of horn ? [['sawtooth', -4, 0.6], ['triangle', 4, 0.8]] : [['sawtooth', -9, 0.6], ['sawtooth', 9, 0.6]]) { const o = osc(w, mtof(m), t); o.detune.value = d; o.connect(gain(l)).connect(lp); o.start(t); o.stop(t + dur + 0.6); }
  lp.connect(g).connect(N.keys);
}

// ------------------------------------------------------------------ drums
const DRUM_SAMPLE = ['kick', 'snare', 'clap', 'hat', 'ohat', 'rim'];
function sample(name, t, vel, rate, dest) {
  const src = ctx.createBufferSource(); src.buffer = kit[name];
  src.playbackRate.value = dest === N.drums ? rate * tuneRatio() : rate;
  const g = gain(vel); src.connect(g).connect(dest); src.start(t);
  return { src, g };
}
let openHat = null, hatSide = false;
// the decks play the drums straight from adlib's mouth
// (the pads tell the picture it was you, so it lights red; semis tunes just this one hit)
let byYou = false;
export function hitDrum(r, t, vel, semis = 0) { const was = drumTune.semis; byYou = true; drumTune.semis = was + semis; try { drum(r, t, vel); } finally { byYou = false; drumTune.semis = was; } }
// one of adlib's own hits at another pitch
function tuned(r, t, vel, semis) { const was = drumTune.semis; drumTune.semis = was + semis; try { drum(r, t, vel); } finally { drumTune.semis = was; } }
function drum(r, t, vel) {
  const name = DRUM_SAMPLE[r], k = KIT_FX[song.kit] || KIT_FX.clean;
  emit('hit', r, t, vel, byYou);
  if (r <= 2) { drumLog.push({ t, r }); if (drumLog.length > 64) drumLog.shift(); }
  if (r === 0) sidechain(t);
  if (r === 3 && openHat) { openHat.g.gain.setTargetAtTime(0, t, 0.012); openHat = null; }    // closed hat chokes the open one
  if (mine()) {
    own.drum(r, t, vel);
    if (under && kit[name]) sample(name, t, vel * [1, 0.85, 0.7, 0.34, 0.36, 0.55][r] * under, k.rate, N.drums);   // the real kit, underneath you
    return;
  }
  if (r === 5 && vibe().cowbell) return song.tone === 'full' ? cowbellNote(chordFor(0).root + 24, t, 0.45 * vel, N.drums) : cowbell(t, vel);   // under a cowbell melody it plays the key's note, quieter
  if (kit[name]) {
    const level = [1, 0.85, 0.7, 0.34, 0.36, 0.55][r];
    const tick32 = Math.round(posAt(t) * 4), chance = q => (song.tone === 'full' ? hash(tick32, song.seed, 121 + q + r * 2) : Math.random());
    const rate = k.rate * (r === 3 ? 0.98 + chance(0) * 0.04 : 1);
    const human = r >= 3 ? 0.9 + chance(1) * 0.14 : 1;             // hats and percussion never hit exactly the same twice
    const dest = mix.spread && (r === 3 || r === 4) ? ((hatSide = !hatSide) ? N.hatL : N.hatR) : N.drums;
    const h = sample(name, t, vel * level * human, rate, dest);
    if (mix.spread && r === 2) h.g.connect(N.clapWide);
    if (r === 1 || r === 2) h.g.connect(N.roomIn);
    if (r === 4) openHat = h;
    return;
  }
  synthDrum(r, t, vel);
}
function noise(dur) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function synthDrum(r, t, vel) {
  if (r === 0) {
    const o = ctx.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(N.drums); o.start(t); o.stop(t + 0.32);
  } else {
    const dur = [0, 0.18, 0.16, 0.04, 0.2, 0.03][r], s = noise(dur), f = ctx.createBiquadFilter(), g = gain(0);
    f.type = r <= 2 ? 'bandpass' : 'highpass'; f.frequency.value = [0, 1800, 1400, 8000, 7000, 2500][r];
    g.gain.setValueAtTime(vel * 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(N.drums); s.start(t);
  }
}
function crash(t, vel) {
  const s = noise(1.4), f = ctx.createBiquadFilter(), g = gain(0);
  f.type = 'highpass'; f.frequency.value = 5200;
  g.gain.setValueAtTime(vel * 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
  s.connect(f).connect(g).connect(N.drums); s.start(t);
}
const DUCK = { jersey: [0.52, 0.66], hyphy: [0.55, 0.68], jazzrap: [0.94, 0.95] };     // how far the music and the bass drop under a kick (1 is not at all)
function sidechain(t) {
  // the music dips under each kick; gently, with a 5 ms fall so it doesn't click
  // How deep depends on the style: Jersey and Hyphy pump, Jazz Rap barely moves.
  const [md, bd] = !mix.duck ? [0.45, 0.72] : (song.tone === 'full' && DUCK[song.vibe]) || [0.72, 0.78];
  for (const [g, depth, rel] of [[N.duck.gain, md, 0.22], [N.bassDuck.gain, bd, 0.12]]) {
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, Math.max(ctx.currentTime, t - 0.005)); g.linearRampToValueAtTime(depth, t); g.linearRampToValueAtTime(1, t + rel);
  }
}
export function audition(row) {
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  if (row < 6) drum(row, t, 1);
  else if (mine()) own.note(chordFor(0).bassRound, t, 0.3, 'bass');
  else { const ch = chordFor(0); vibe().bass === '808' ? bass808(ch.bass808, t, 0.4, 1, false) : bassRound(ch.bassRound, t, 0.25, false); }
}

// ------------------------------------------------------------------ bass
let lastBass = null;
function bass808(midi, t, dur, vel, glide) {
  const f = mtof(midi), o = ctx.createOscillator(), g = gain(0);
  o.type = 'sine';
  const ringing = lastBass && lastBass.end > t + 0.005;
  if (lastBass) { lastBass.g.gain.cancelScheduledValues(t); lastBass.g.gain.setTargetAtTime(0, t, 0.012); lastBass.o.stop(t + 0.15); }
  if (glide && ringing && lastBass.f !== f) {
    o.frequency.setValueAtTime(lastBass.f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.085);      // the slide
  } else {
    o.frequency.setValueAtTime(f * 2.4, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045);         // the knock
  }
  const hold = Math.max(0.12, dur * 0.85);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.95, t + 0.004);
  g.gain.setValueAtTime(vel * 0.95, t + hold * 0.5); g.gain.setTargetAtTime(0, t + hold * 0.5, Math.max(0.06, hold * 0.3));
  o.connect(g).connect(N.bass);
  o.start(t); const end = t + hold + 0.9; o.stop(end);
  lastBass = { o, g, f, end: t + hold };
}
function bassRound(midi, t, dur, glide) {
  const f = mtof(midi), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = gain(0);
  o1.type = 'sawtooth'; o2.type = 'sine';
  if (glide && lastBass && lastBass.f !== f && lastBass.end > t - 0.12) {
    for (const o of [o1, o2]) { o.frequency.setValueAtTime(lastBass.f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); }
  } else { o1.frequency.value = f; o2.frequency.value = f; }
  lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.16);
  const d = Math.max(0.14, dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.62, t + 0.006); g.gain.setTargetAtTime(0, t + d * 0.7, 0.07);
  const g1 = gain(0.45); o1.connect(g1).connect(lp); o2.connect(lp); lp.connect(g).connect(N.bass);
  const end = t + d + 0.5; o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
  lastBass = { o: o1, g, f, end: t + d };
}


// ------------------------------------------------------------------ full bass
// One instrument per style, picked with the Bass sound control. Classic is bass808 and
// bassRound above. These are starting recipes, tuned by ear.
let noiseBuf = null, driveCurve = null, hardCurve = null;   // for the Full bass
function bassNoise() {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}
function thump(t, freq, len, level) {                  // a short burst of filtered noise, for the attack
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(0);
  s.buffer = bassNoise(); f.type = freq > 1000 ? 'highpass' : 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(N.bass); s.start(t); s.stop(t + len + 0.01);
}
const osc = (type, f, t) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); return o; };
// measured trims, so the six Full basses come out equally loud (each about -15 dB on its own)
const BASS_TRIM = { hyphy: 1.36, phonk: 0.86, jazzrap: 0.74, trap: 0.74, drill: 1.36, jersey: 1.36, gfunk: 1.32, boombap: 0.66, soul: 0.71, lofi: 0.9, afro: 1.33 };
function fullBass(id, midi, t, dur, glide, move) {
  const f = mtof(midi), oscs = [], out = gain(0);
  const ringing = lastBass && lastBass.end > t + 0.005, from = lastBass ? lastBass.f : f;
  if (lastBass) { lastBass.g.gain.cancelScheduledValues(t); lastBass.g.gain.setTargetAtTime(0, t, 0.012); for (const o of lastBass.os || [lastBass.o]) o.stop(t + 0.15); }
  // a slide takes a 16th or so to arrive: from the note before, or from a fifth below when that was the same note
  const into = move && move.into ? { from: from !== f ? from : f * 0.667, time: Math.min(dur * 0.6, stepDur() * (id === 'drill' ? 1.3 : 0.9)) } : glide && ringing && from !== f ? { from, time: 0.08 } : null;
  const up = move && move.up ? Math.pow(2, move.up / 12) : 1;                 // and Drill's last note leaves upward
  const slide = (o, mul = 1) => {
    if (into) { o.frequency.setValueAtTime(into.from * mul, t); o.frequency.exponentialRampToValueAtTime(f * mul, t + into.time); }
    if (up !== 1) { o.frequency.setValueAtTime(f * mul, t + dur * 0.62); o.frequency.exponentialRampToValueAtTime(f * mul * up, t + dur * 0.9); }
  };
  let hold = Math.max(0.12, dur * 0.85), tail = 0.08, level = 0.8;
  if (id === 'trap') {
    // 808 with drive: a sharp knock down to the note, a click, a long tail
    const o = osc('sine', f, t), sh = ctx.createWaveShaper();
    if (!driveCurve) driveCurve = tanhCurve(1.25);
    sh.curve = driveCurve; sh.oversample = '2x';
    if (into) slide(o); else { o.frequency.setValueAtTime(f * 3.2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); }
    o.connect(sh).connect(out); oscs.push(o); thump(t, 3000, 0.006, 0.35);
    hold = Math.max(0.2, dur * 0.95); tail = 0.32; level = 0.72;
  } else if (id === 'phonk') {
    // the same 808 pushed until it breaks up: heavy drive, then a lowpass so the fizz stays off the cowbell
    const o = osc('sine', f, t), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter();
    if (!hardCurve) hardCurve = tanhCurve(5);
    sh.curve = hardCurve; sh.oversample = '4x'; lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.5;
    if (into) slide(o); else { o.frequency.setValueAtTime(f * 3, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035); }
    o.connect(sh).connect(lp).connect(out); oscs.push(o); thump(t, 3000, 0.006, 0.25);
    hold = Math.max(0.18, dur * 0.95); tail = 0.2; level = 0.7;
  } else if (id === 'jazzrap') {
    // an upright: a woody thump, a round note that leans up into pitch, and a quick natural fade
    const lp = ctx.createBiquadFilter(), o = osc('sine', f, t), tri = osc('triangle', f, t), body = gain(1);
    lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.setValueAtTime(950, t); lp.frequency.exponentialRampToValueAtTime(300, t + 0.13);
    for (const x of [o, tri]) { x.frequency.setValueAtTime(f * 0.94, t); x.frequency.exponentialRampToValueAtTime(f, t + 0.05); }
    body.gain.setValueAtTime(1, t + 0.02); body.gain.setTargetAtTime(0.25, t + 0.03, 0.17);
    o.connect(lp); tri.connect(gain(0.55)).connect(lp); lp.connect(body).connect(out); oscs.push(o, tri);
    thump(t, 220, 0.03, 0.7); hold = Math.min(Math.max(hold, 0.3), 0.6); tail = 0.09; level = 0.95;
  } else if (id === 'drill' || id === 'jersey' || id === 'hyphy') {
    // detuned saws growling through a moving filter, with a sine under them
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    for (const c of [-12, 12]) { const o = osc('sawtooth', f, t); o.detune.value = c; slide(o); const g = gain(0.28); o.connect(g).connect(lp); oscs.push(o); }
    const sub = osc('sine', f, t); slide(sub); sub.connect(gain(0.48)).connect(out); oscs.push(sub);
    lp.connect(out); tail = 0.12; level = 0.75;
  } else if (id === 'gfunk') {
    // the Moog-style lead bass: saw and square through a resonant, sweeping filter
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 9;
    lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(480, t + 0.2);
    for (const [ty, l] of [['sawtooth', 0.32], ['square', 0.2]]) { const o = osc(ty, f, t); slide(o); o.connect(gain(l)).connect(lp); oscs.push(o); }
    const sub = osc('sine', f, t); slide(sub); sub.connect(gain(0.5)).connect(out); oscs.push(sub);
    lp.connect(out); tail = 0.1; level = 0.7;
  } else if (id === 'boombap' || id === 'soul') {
    // a finger bass: a soft thump, then a round note that closes fast (Boom Bap's is filtered darker, off a dusty record)
    const dark = id === 'boombap';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
    lp.frequency.setValueAtTime(dark ? 700 : 1300, t); lp.frequency.exponentialRampToValueAtTime(dark ? 220 : 340, t + 0.08);
    const o = osc('sine', f, t), tri = osc('triangle', f, t); slide(o); slide(tri);
    o.connect(lp); tri.connect(gain(0.35)).connect(lp); lp.connect(out); oscs.push(o, tri);
    thump(t, 280, 0.018, 0.5); hold = Math.min(hold, 0.5); tail = 0.07; level = 0.95;
  } else if (id === 'lofi') {
    // rounder and woodier: a sine with a soft second harmonic, a slow start and a little wobble
    const o = osc('sine', f, t), h = osc('sine', f * 2, t), lfo = osc('sine', 5, t), dep = gain(f * 0.0035);
    lfo.connect(dep); dep.connect(o.frequency); dep.connect(h.frequency);
    slide(o); slide(h, 2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 260;                 // dark, like the rest of the tape
    o.connect(lp); h.connect(gain(0.15)).connect(lp); lp.connect(out); oscs.push(o, h, lfo);
    tail = 0.12; level = 0.9;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level * BASS_TRIM.lofi, t + 0.025);
  } else {
    // afro: a log drum, a hollow knock that drops in pitch and dies quickly
    const o = osc('sine', f * 1.7, t), hol = osc('triangle', f * 2, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    hol.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08);
    o.connect(out); hol.connect(gain(0.18)).connect(out); oscs.push(o, hol);
    thump(t, 900, 0.01, 0.25); hold = Math.min(hold, 0.14); tail = 0.09; level = 0.95;
  }
  level *= BASS_TRIM[id] || 1;
  if (id !== 'lofi') { out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.004); }
  const held = hold * (up !== 1 ? 0.95 : 0.5);                                  // a note that slides up has to last long enough to hear it
  out.gain.setValueAtTime(level, t + held); out.gain.setTargetAtTime(0, t + held, Math.max(0.03, tail));
  out.connect(N.bass);
  const end = t + hold + tail * 6 + 0.1;
  for (const o of oscs) { o.start(t); o.stop(end); }
  lastBass = { o: oscs[0], os: oscs, g: out, f: f * up, end: t + hold };
}
export { fullBass };



// ------------------------------------------------------------------ chord instruments
// On the Full sound each style plays its chords on its own instrument (Classic is the piano).
function chordNote(inst, midi, t, dur, vel) {
  const f = mtof(midi), out = gain(0), oscs = [], d = Math.max(0.12, dur);
  const o = (type, fr, l, det = 0) => { const x = ctx.createOscillator(); x.type = type; x.frequency.value = fr; x.detune.value = det; const g = gain(l); x.connect(g); oscs.push(x); return g; };
  let end = t + d + 0.4, level = 0.1 * vel;
  if (inst === 'ep') {                 // electric piano: a soft bell on a sine, the bell fading first
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), idx = gain(0); car.frequency.value = f; mod.frequency.value = f;
    idx.gain.setValueAtTime(f * 1.4, t); idx.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.35); mod.connect(idx).connect(car.frequency);
    car.connect(out); oscs.push(car, mod); level = 0.16 * vel;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.006); out.gain.setTargetAtTime(level * 0.5, t + 0.05, 0.3); out.gain.setTargetAtTime(0, t + d, 0.12);
  } else if (inst === 'organ') {       // organ: three drawbars, a slow wobble, held the whole length
    o('sine', f, 0.5).connect(out); o('sine', f * 2, 0.28).connect(out); o('sine', f * 3, 0.14).connect(out);
    const lfo = ctx.createOscillator(), dep = gain(0.18); lfo.frequency.value = 5.8; lfo.connect(dep).connect(out.gain); oscs.push(lfo);
    level = 0.075 * vel; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.02); out.gain.setValueAtTime(level, t + d - 0.03); out.gain.linearRampToValueAtTime(0, t + d + 0.06); end = t + d + 0.1;
  } else if (inst === 'synth') {       // g-funk synth chords: saw and square through a soft filter that opens and settles
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2200, t + 0.08); lp.frequency.setTargetAtTime(1100, t + 0.1, 0.3);
    o('sawtooth', f, 0.3, -5).connect(lp); o('square', f, 0.18, 5).connect(lp); lp.connect(out);
    level = 0.06 * vel; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.015); out.gain.setValueAtTime(level, t + d - 0.05); out.gain.linearRampToValueAtTime(0, t + d + 0.15); end = t + d + 0.2;
  } else if (inst === 'pluck') {       // a guitar-like pluck: bright, quick to fade, strummed
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.18);
    o('triangle', f, 0.6).connect(lp); o('sawtooth', f * 2, 0.08).connect(lp); lp.connect(out);
    level = 0.12 * vel; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.003); out.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(0.9, d + 0.3)); end = t + Math.min(0.9, d + 0.3) + 0.05;
  } else if (inst === 'strings') {     // dark strings: detuned saws, slow to swell, filtered down
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.5;
    o('sawtooth', f, 0.25, -9).connect(lp); o('sawtooth', f, 0.25, 9).connect(lp); lp.connect(out);
    level = 0.05 * vel; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + Math.min(0.25, d * 0.5)); out.gain.setValueAtTime(level, t + d); out.gain.linearRampToValueAtTime(0, t + d + 0.35); end = t + d + 0.4;
  } else {                             // stab: a short square chord, cut off fast
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.1);
    o('square', f, 0.3).connect(lp); o('sawtooth', f, 0.2, 7).connect(lp); lp.connect(out);
    level = 0.06 * vel; const L = Math.min(d, 0.16); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.003); out.gain.setValueAtTime(level, t + L * 0.6); out.gain.linearRampToValueAtTime(0, t + L); end = t + L + 0.05;
  }
  out.connect(N.keys);
  for (const x of oscs) { x.start(t); x.stop(end); }
}
// a cowbell, for phonk: two squares a fifth-ish apart through a band filter
function cowbell(t, vel) {
  const out = gain(0), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 1.2;
  for (const fr of [540, 800]) { const x = ctx.createOscillator(); x.type = 'square'; x.frequency.value = fr; x.connect(bp); x.start(t); x.stop(t + 0.4); }
  out.gain.setValueAtTime(0.32 * vel, t); out.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  bp.connect(out).connect(N.drums);
}

// and the cowbell with a pitch: the same two squares, on a note. Phonk's melody.
function cowbellNote(midi, t, vel, dest = N.lead) {
  while (midi > 86) midi -= 12;
  const f = mtof(midi), out = gain(0), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 1.2;
  for (const [m, l] of [[1, 0.6], [1.483, 0.4]]) { const x = osc('square', f * m, t); x.connect(gain(l)).connect(bp); x.start(t); x.stop(t + 0.42); }
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.17 * vel, t + 0.002); out.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.07); out.gain.exponentialRampToValueAtTime(0.0005, t + 0.4);
  bp.connect(out).connect(dest);
}

// ------------------------------------------------------------------ full lead
// The Classic lead is one plain waveform per note, the way old game consoles made music.
// Full layers detuned copies so the note has width and movement, adds a breath of noise
// at the start, and lets the filter and pitch drift a little.
function fullLead(type, midi, t, dur, vel) {
  const up = type === 'whistle' ? 12 : 12, f = mtof(midi + up), out = gain(0), lp = ctx.createBiquadFilter(), oscs = [];
  lp.type = 'lowpass'; lp.Q.value = 0.8;
  let atk = 0.006, len = Math.max(0.25, dur + 0.2), level = 0.16 * vel;
  const voice = (wave, detune, l) => { const o = ctx.createOscillator(); o.type = wave; o.frequency.value = f; o.detune.value = detune; o.connect(gain(l)).connect(lp); oscs.push(o); return o; };
  if (type === 'horn') {
    // a muted horn: a saw and a triangle under a dark lowpass, a slow breath in, a little vibrato
    voice('sawtooth', -3, 0.35); voice('triangle', 3, 0.5);
    const vib = ctx.createOscillator(), vd = gain(0); vib.frequency.value = 5; vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(7, t + 0.3); vib.connect(vd); for (const x of oscs) vd.connect(x.detune); oscs.push(vib);
    lp.frequency.value = Math.min(1500, f * 2.5); lp.Q.value = 0.5; atk = 0.05; len = dur + 0.1; level = 0.14 * vel;
  } else if (type === 'bell') {
    // a soft electric piano bell: two FM pairs a few cents apart, plus a sine an octave down
    for (const d of [-6, 6]) {
      const car = voice('sine', d, 0.5), mod = ctx.createOscillator(), idx = gain(0);
      mod.frequency.value = f * 2; mod.detune.value = d; idx.gain.setValueAtTime(f * 1.6, t); idx.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
      mod.connect(idx).connect(car.frequency); oscs.push(mod);
    }
    const low = voice('sine', 0, 0.35); low.frequency.value = f / 2;
    lp.frequency.value = 6000; len = 1.1; level = 0.22 * vel;
  } else if (type === 'whistle') {
    // the g-funk lead: a sine and a soft triangle, a little apart, with a slow vibrato that eases in
    const a = voice('sine', -4, 0.6), b = voice('triangle', 5, 0.35), vib = ctx.createOscillator(), vd = gain(0);
    vib.frequency.value = 5.4; vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(9, t + 0.25);
    vib.connect(vd); vd.connect(a.detune); vd.connect(b.detune); oscs.push(vib);
    lp.frequency.value = 3500; atk = 0.03; len = dur + 0.12; level = 0.2 * vel;
  } else {
    // the pluck: three detuned saws through a filter that closes, like a plucked synth string
    // one saw and two softer triangles: the body of a pluck without the buzz
    voice('sawtooth', 0, 0.22); voice('triangle', -7, 0.4); voice('triangle', 7, 0.4);
    lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.2);
    level = 0.14 * vel;
  }
  // a breath of noise at the very start
  const n = ctx.createBufferSource(), nf = eq2('bandpass', f * 3, 1.2), ng = gain(0);
  n.buffer = bassNoise(); ng.gain.setValueAtTime(0.018 * vel, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
  n.connect(nf).connect(ng).connect(N.lead); n.start(t); n.stop(t + 0.05);
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + atk);
  if (type === 'whistle' || type === 'horn') { out.gain.setValueAtTime(level, t + Math.max(atk, len - 0.1)); out.gain.linearRampToValueAtTime(0, t + len); }
  else out.gain.exponentialRampToValueAtTime(0.0005, t + len);
  lp.connect(out).connect(N.lead);
  for (const o of oscs) { o.start(t); o.stop(t + len + 0.05); }
}
const eq2 = (type, freq, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = Math.min(2500, freq); f.Q.value = q; return f; };

// ------------------------------------------------------------------ keys, pad, lead
function key(midi, t, dur, vel, dest = N.music) {
  const base = midi < 54 ? 48 : midi < 66 ? 60 : 72, buf = kit['keys_' + base];
  if (!buf) return pluck(midi, t, dur, vel * 0.6, dest);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const rate = Math.pow(2, (midi - base) / 12);
  src.playbackRate.setValueAtTime(rate, t);
  if (song.kit === 'dusty') {                              // tape wobble
    const w = 0.0035 * rate;
    for (let k = 1; k <= 6; k++) src.playbackRate.linearRampToValueAtTime(rate + (k % 2 ? w : -w), t + k * 0.21);
  }
  const g = gain(0); g.gain.setValueAtTime(vel * 0.42, t); g.gain.setTargetAtTime(0, t + dur, 0.09);
  src.connect(g).connect(dest); src.start(t); src.stop(t + dur + 0.7);
}
function pad(midis, t, dur, lvl = 1) {
  const lp = ctx.createBiquadFilter(), g = gain(0), full = song.tone === 'full' && mix.bed, v = 0.085 * lvl;
  lp.type = 'lowpass'; lp.frequency.value = (full ? 1500 : 650) + (perf.on ? perf.heat * 9 : 300); lp.Q.value = 0.6;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.3);
  g.gain.setValueAtTime(v, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, t + dur + 0.5);
  for (const m of midis) for (const det of [-8, 7]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
    o.connect(lp); o.start(t); o.stop(t + dur + 0.6);
  }
  lp.connect(g).connect(N.keys);
}
function pluck(midi, t, dur, vel, dest = N.lead) {
  const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = gain(0);
  o.type = 'triangle'; o.frequency.value = mtof(midi);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.25, dur + 0.2));
  o.connect(lp).connect(g).connect(dest); o.start(t); o.stop(t + Math.max(0.3, dur + 0.25));
}
function bell(midi, t, vel) {
  const f = mtof(midi), car = ctx.createOscillator(), mod = ctx.createOscillator(), idx = gain(0), g = gain(0);
  mod.frequency.value = f * 3.01; car.frequency.value = f;
  idx.gain.setValueAtTime(f * 2.2, t); idx.gain.exponentialRampToValueAtTime(1, t + 0.3);
  mod.connect(idx).connect(car.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.2, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  car.connect(g).connect(N.lead); car.start(t); mod.start(t); car.stop(t + 1); mod.stop(t + 1);
}
let whistle = null;
function whistleNote(midi, t, dur) {
  const f = mtof(midi + 12);
  if (!whistle || whistle.dead < t) {
    const o = ctx.createOscillator(), g = gain(0), lfo = ctx.createOscillator(), lg = gain(5);
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); lfo.frequency.value = 5.6; lfo.connect(lg).connect(o.detune);
    o.connect(g).connect(N.lead); o.start(t); lfo.start(t);
    whistle = { o, g, lfo, dead: 0 };
  } else { whistle.o.frequency.cancelScheduledValues(t); whistle.o.frequency.setTargetAtTime(f, t, 0.035); }    // portamento
  const w = whistle;
  w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(0.11, t, 0.02); w.g.gain.setTargetAtTime(0, t + dur + 0.05, 0.09);
  w.dead = t + dur + 0.6;
  // retire the oscillator once it has been quiet for a while
  clearTimeout(w.timer); w.timer = setTimeout(() => { if (whistle === w && ctx.currentTime > w.dead) { try { w.o.stop(); w.lfo.stop(); } catch {} whistle = null; } }, (dur + 1.2) * 1000 + Math.max(0, (t - ctx.currentTime) * 1000));
}
// ------------------------------------------------------------------ the worm
// The g-funk lead, after the Ohio Players' "Funky Worm": one high voice that never restarts. It
// slides from note to note, scoops up into a phrase from below, and its wobble comes in late and wide.
// Three of them: the classic (thin, nasal, lazy), the whine (higher, cleaner, held) and the
// squiggle (quick, with a dive off the end of a phrase).
const WORMS = {
  worm:     { waves: [['sawtooth', 0, 0.5], ['square', 6, 0.28]], cut: 2.4, q: 5, glide: 0.055, scoop: -200, vib: 5.2, depth: 30, late: 0.22, level: 0.062, fall: 0 },
  whine:    { waves: [['sine', 0, 0.7], ['triangle', 4, 0.3], ['sawtooth', -3, 0.07]], cut: 4, q: 1, glide: 0.04, scoop: -100, vib: 5.8, depth: 20, late: 0.3, level: 0.09, fall: 0 },
  squiggle: { waves: [['square', 0, 0.4], ['sawtooth', 9, 0.2]], cut: 2, q: 7, glide: 0.022, scoop: -500, vib: 6.6, depth: 42, late: 0.12, level: 0.055, fall: -1200 },
};
const isWorm = type => !!WORMS[type];
let wormV = null;
function wormNote(type, midi, t, dur, vel = 1) {
  const W = WORMS[type]; let m = midi + 24; while (m > 103) m -= 12;     // two octaves over the melody, the worm's register; folded down past a top G so it can't screech
  const f = mtof(m), cut = Math.min(9000, f * W.cut);
  if (wormV && (wormV.type !== type || wormV.dead < t)) { const w = wormV; wormV = null; w.g.gain.setTargetAtTime(0, Math.max(t, ctx.currentTime), 0.02); setTimeout(() => { for (const x of w.oscs) try { x.stop(); } catch {} }, Math.max(0, (t - ctx.currentTime) * 1000) + 400); }
  if (!wormV) {
    const lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = gain(0), lfo = ctx.createOscillator(), lg = gain(0), oscs = [lfo];
    lp.type = 'lowpass'; lp.Q.value = W.q; lp.frequency.setValueAtTime(cut, t); hp.type = 'highpass'; hp.frequency.value = 350;
    for (const [wave, det, lvl] of W.waves) { const o = ctx.createOscillator(); o.type = wave; o.detune.value = det; o.frequency.setValueAtTime(f * Math.pow(2, W.scoop / 1200), t); o.frequency.setTargetAtTime(f, t, 0.03); lg.connect(o.detune); o.connect(gain(lvl)).connect(lp); o.start(t); oscs.push(o); }
    lfo.frequency.value = W.vib; lfo.connect(lg); lfo.start(t);
    lp.connect(hp).connect(g).connect(N.lead);
    wormV = { type, oscs, tone: oscs.slice(1), lp, g, lg, dead: 0 };
  } else {
    for (const o of wormV.tone) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(f, t, W.glide); }     // the slide
    wormV.lp.frequency.cancelScheduledValues(t); wormV.lp.frequency.setTargetAtTime(cut, t, W.glide);
  }
  const w = wormV;
  // the wobble: nothing at first, then wide once the note has settled
  w.lg.gain.cancelScheduledValues(t); w.lg.gain.setTargetAtTime(0, t, 0.02); if (dur > W.late + 0.08) w.lg.gain.setTargetAtTime(W.depth, t + W.late, 0.12);
  w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(W.level * vel, t, 0.015); w.g.gain.setTargetAtTime(0, t + dur, 0.07);
  // the squiggle dives off the end of a phrase; a note that follows straight on cancels the dive
  if (W.fall) for (const o of w.tone) o.frequency.setTargetAtTime(f * Math.pow(2, W.fall / 1200), t + dur, 0.12);
  w.dead = t + dur + 0.35;
  clearTimeout(w.timer); w.timer = setTimeout(() => { if (wormV === w && ctx.currentTime > w.dead) { for (const x of w.oscs) try { x.stop(); } catch {} wormV = null; } }, (dur + 1) * 1000 + Math.max(0, (t - ctx.currentTime) * 1000));
}
function lead(midi, t, dur, type, vel = 1) {
  if (mine()) return own.note(midi, t, dur + 0.05, 'lead', vel);
  if (isWorm(type)) { if (song.tone !== 'full') return whistleNote(midi, t, dur); return wormNote(type, midi, t, dur, vel); }
  if (type === 'cowbell') return cowbellNote(midi + 12, t, vel);
  if (song.tone === 'full' && type !== 'keys') return fullLead(type, midi, t, dur, vel);
  if (type === 'bell') bell(midi + 12, t, 0.9);
  else if (type === 'whistle') whistleNote(midi, t, dur);
  else if (type === 'keys') key(midi + 12, t, dur + 0.15, 0.75, N.lead);
  else pluck(midi + 12, t, dur, 0.7);
}

// ------------------------------------------------------------------ performance hooks
// The beat makes room while you rap and opens up as you heat up.
export function setPerf({ on: isOn, heat, rapping }) {
  if (isOn !== undefined) perf.on = isOn;
  if (heat !== undefined) perf.heat = heat;
  if (rapping !== undefined) perf.rapping = rapping;
  if (!ctx) return;
  const t = ctx.currentTime;
  N.musicFilter.frequency.setTargetAtTime(perf.on ? 1500 + perf.heat * 150 : 16000, t, 0.25);
  N.lead.gain.setTargetAtTime(perf.on && perf.rapping ? 0.12 : 1, t, perf.rapping ? 0.08 : 0.6);
  N.music.gain.setTargetAtTime(perf.on && perf.rapping ? 0.62 : 0.8, t, 0.2);
}
// each new sound on its own, so a test can set it against what was there before
export const soundParts = { squeak, strings, swell, logDrum, shaker, ride, slap, stab, cowbellNote, crash, chordNote, pad, lead };
export const levelOf = (() => { let buf = null; return () => {
  if (!ctx) return 0; if (!buf) buf = new Uint8Array(N.analyser.fftSize);
  N.analyser.getByteTimeDomainData(buf); let s = 0;
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
  return Math.sqrt(s / buf.length);
}; })();
export { ROWS };
