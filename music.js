// All the music: original tracks synthesised with Web Audio (no files), in the same heavy style as the intro.
// game.js asks for a track every frame with Music.want(name) and it crossfades when that changes:
//   intro   the intro's build and drop, then it loops on the title screen and the win screen
//   farm / forest / city   one calmer track per level, half-time and spacious so the gunfire sits on top
//   boss0 / boss1 / boss2  the boss fight: fast, double kick, screaming lead; each level's boss is higher and faster
//   map     the between-levels map: slow, creepy music-box picking over a drone
//   heaven  CLAV's cutscene: choir, bells and harp in D major
//   final / finalrage  WhatsApp Horse, the last boss; finalrage once he goes ONLINE
// intro.js drives the intro with Music.start(buildAt, dropAt) and Music.dropNow(). N mutes the music.
const Music = (() => {
  const D2 = 73.42;                               // the low D everything is tuned to
  // Tracks, one 16th note per character, 16 per bar; bars cycle independently per part.
  // Notes are semitones above D in base 36 (0-9, then a=10, b=11, c=12...), '-' holds the note, '.' rests.
  // gtr: distorted power chords (palm-muted when one step long); pad: a soft held drone; arp: clean picking an octave up;
  // lead: a raw square lead two octaves up; kick/snare/hat: 'x' hit, 'o' soft. kickOnChug: a kick on every low-D chug.
  const SONGS = {
    intro: { bpm: 135, vol: 1, kickOnChug: true, crash: 4,
      gtr: ['00.00.0.00.0.3-.', '00.00.0.00.0.1-6', '0.0.0.0.0000.3.5', '00.00.0.6-5-3-1-'],
      snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.'] },
    farm: { bpm: 104, vol: 0.55, crash: 8,
      gtr: ['0---..0.0...3---', '0---..0.0...5-3-', '0---..0.0...3---', '1-----0-----....'],
      arp: ['c...a...7...a...', 'c...a...7...5...', 'c...a...7...a...', 'd...c...a...7...'],
      kick: ['x.....x.x.......'], snare: ['........x.......'], hat: ['x.o.x.o.x.o.x.o.'] },
    forest: { bpm: 92, vol: 0.55,
      pad: ['0---------------', '1---------------', '0---------------', '6-------5-------'],
      gtr: ['0.......0.0.....', '0.......0.0.1...', '0.......0.0.....', '6.......5.......'],
      arp: ['0.3.7.3.a.7.3.7.', '1.4.8.4.b.8.4.8.', '0.3.7.3.a.7.3.7.', '6.9.d.9.5.8.c.8.'],
      kick: ['x..x............'], snare: ['............o...'] },
    city: { bpm: 118, vol: 0.55, crash: 8,
      gtr: ['0.0.0.0.0.0.3-0.', '0.0.0.0.0.0.5-3-', '0.0.0.0.0.0.3-0.', '1-1-1-1-6---5---'],
      lead: ['................', '................', 'c-------a-------', '9-------8-------'],
      kick: ['x...x...x...x...'], snare: ['....x.......x...'], hat: ['oxoxoxoxoxoxoxox'] },
    boss: { bpm: 150, vol: 0.8, kickOnChug: true, crash: 2,
      gtr: ['000.000.00.0.1-.', '000.000.00.0.6-5', '0.00.00.0.00c-b-', '000.000.6-5-3-1-'],
      lead: ['................', '................', 'c---------------', 'b-------6-------'],
      kick: ['..x...x...x...x.'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.'] },
    // WhatsApp Horse: the hardest track - near-constant chugs, a double-kick floor, crashes every other bar, a wailing lead
    final: { bpm: 172, vol: 0.75, kickOnChug: true, crash: 2,
      gtr: ['0000.000.000.1-.', '0000.000.000.6-5', '0.0.00.0.0.0c-b-', '0000.000.6-5-1-0-'],
      lead: ['c-----b-----6---', 'c-----f-----e---', 'c-b-c-b-c-b-6---', 'f---e---c---b---'],
      kick: ['x.x.x.x.x.x.x.x.'], snare: ['....x.......x...'], hat: ['xoxoxoxoxoxoxoxo'] },
    // CLAV's cutscene: a choir swelling through D - A - Bm - G, bells ringing out the chords, a soft harp underneath
    heaven: { bpm: 66, vol: 0.7, minor: [9],
      choir: ['0---------------', '7---------------', '9---------------', '5---------------'],
      bell: ['c.......g...j...', 'b.......e...j...', 'c.......g...e...', 'c...9.......e...'],
      arp: ['0.4.7.c.7.4.7.c.', '7.b.e.j.e.b.e.j.', '9.c.g.l.g.c.g.l.', '5.9.c.h.c.9.c.h.'] },
    map: { bpm: 76, vol: 0.5,
      pad: ['0---------------', '5---------------', '3---------------', '1-------0-------'],
      arp: ['0...7...c...7...', '5...c...h...c...', '3...a...f...a...', '1...8...d...7...'],
      kick: ['o...............'] },
  };
  const BOSS_LEVEL = [{ key: 0, bpm: 0 }, { key: 1, bpm: 8 }, { key: 3, bpm: 16 }]; // each boss a step higher and faster
  function song(name) {
    if (name === 'finalrage') return { ...SONGS.final, key: 1, bpm: SONGS.final.bpm + 14, crash: 1 };   // WhatsApp Horse ONLINE: up a step and faster
    const m = /^boss(\d)$/.exec(name);
    if (!m) return SONGS[name];
    const v = BOSS_LEVEL[+m[1]] || BOSS_LEVEL[0];
    return { ...SONGS.boss, key: v.key, bpm: SONGS.boss.bpm + v.bpm };
  }

  let ac, master, noiseBuf, cur = null, timer = 0, muted = false;
  const LOOK = 1.2;                                // seconds scheduled ahead (background tabs only wake about once a second)

  function setup() {
    ac = AC;                                       // game.js's AudioContext, made in the first click
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.42; master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(pump, 100);
  }

  function makeBus(vol) {                          // one track's mixer: its own fader (for crossfades) and guitar amp
    const out = ac.createGain(); out.gain.value = vol; out.connect(master);
    const dist = ac.createWaveShaper(), curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * 18) * 0.8;   // hard fuzz
    dist.curve = curve; dist.oversample = '4x';
    const scoop = ac.createBiquadFilter(); scoop.type = 'peaking'; scoop.frequency.value = 700; scoop.gain.value = -8;
    const cab = ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3200; cab.Q.value = 0.7;   // speaker cabinet roll-off
    const gtr = ac.createGain(); gtr.gain.value = 0.32;
    dist.connect(scoop); scoop.connect(cab); cab.connect(gtr); gtr.connect(out);
    const build = ac.createGain(); build.connect(out);
    return { out, dist, build };
  }

  const noise = () => { const n = ac.createBufferSource(); n.buffer = noiseBuf; return n; };
  function env(g, t, peak, attack, len) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); }
  const hz = (semis, base = D2) => base * Math.pow(2, semis / 12);

  function kick(t, vol, dest) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env(g, t, vol, 0.003, 0.35); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
  }
  function snare(t, vol, dest) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    env(g, t, 0.7 * vol, 0.002, 0.2); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.25);
    const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 190;
    env(og, t, 0.4 * vol, 0.002, 0.1); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.12);
  }
  function hat(t, vol, dest) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 8000; env(g, t, vol, 0.001, 0.05);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.06);
  }
  function crash(t, dest) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 4000; env(g, t, 0.35, 0.003, 2.2);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t); n.stop(t + 2.3);
  }
  function chord(t, semis, len, bus) {             // a power chord: root, fifth, octave, two strings slightly apart
    const g = ac.createGain(), f = hz(semis);
    g.gain.setValueAtTime(1, t); g.gain.setTargetAtTime(0, t + len * 0.85, 0.02);
    for (const [mult, det] of [[1, -6], [1, 6], [1.4983, 0], [2, 4]]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mult; o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + len + 0.1);
    }
    g.connect(bus.dist);
  }
  function pluck(t, semis, dest) {                 // clean picked note, a music box in a haunted house
    const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    env(g, t, 0.16, 0.004, 1.1);
    for (const [type, mult] of [['triangle', 1], ['sine', 2]]) { const o = ac.createOscillator(); o.type = type; o.frequency.value = hz(semis, D2 * 2) * mult; o.connect(lp); o.start(t); o.stop(t + 1.2); }
    lp.connect(g); g.connect(dest);
  }
  function lead(t, semis, len, dest) {             // a raw square lead with a slow vibrato
    const o = ac.createOscillator(), v = ac.createOscillator(), vg = ac.createGain(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = hz(semis, D2 * 4); v.frequency.value = 5.5; vg.gain.value = 9;
    v.connect(vg); vg.connect(o.detune); lp.type = 'lowpass'; lp.frequency.value = 1800;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.05); g.gain.setValueAtTime(0.09, t + len * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(g); g.connect(dest); o.start(t); v.start(t); o.stop(t + len + 0.05); v.stop(t + len + 0.05);
  }
  function pad(t, semis, len, dest) {              // a soft, dark, held drone
    const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + Math.min(0.6, len / 3)); g.gain.setValueAtTime(0.22, t + len * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len);
    for (const [mult, det] of [[0.5, 0], [1, -8], [1, 8]]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(semis) * mult; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + len + 0.05); }
    lp.connect(g); g.connect(dest);
  }

  function choir(t, root, len, minor, dest) {       // "aah" voices: a triad of soft detuned saws through a vowel-ish filter, with vibrato
    const g = ac.createGain(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter();
    f1.type = 'bandpass'; f1.frequency.value = 800; f1.Q.value = 1.2; f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 1.5;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + Math.min(0.8, len / 3)); g.gain.setValueAtTime(0.32, t + len * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.3);
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5; vg.gain.value = 6; vib.connect(vg); vib.start(t); vib.stop(t + len + 0.4);
    for (const s of [0, minor ? 3 : 4, 7, 12]) for (const det of [-7, 7]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(root + s, D2 * 4); o.detune.value = det; vg.connect(o.detune);
      o.connect(f1); o.connect(f2); o.start(t); o.stop(t + len + 0.4);
    }
    f1.connect(g); f2.connect(g); g.connect(dest);
  }
  function bell(t, semis, dest) {                   // a church-ish bell: a pure tone with a metallic overtone, ringing out
    for (const [mult, vol, len] of [[1, 0.14, 2.6], [2.76, 0.05, 1.2], [5.4, 0.02, 0.6]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz(semis, D2 * 4) * mult;
      env(g, t, vol, 0.004, len); o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.05);
    }
  }

  const bar = (part, n) => part ? part[n % part.length] : null;
  function held(s, i) { let n = 1; while (i + n < 16 && s[i + n] === '-') n++; return n; }
  const note = c => c !== '.' && c !== '-' && c !== undefined;
  const hit = c => c === 'x' ? 1 : c === 'o' ? 0.45 : 0;

  function playStep(p) {                           // everything on one 16th note of the playing track
    const s = p.song, t = p.next, b = Math.floor(p.step / 16), i = p.step % 16, step = 60 / s.bpm / 4, k = s.key || 0, bus = p.bus;
    const g = bar(s.gtr, b), pd = bar(s.pad, b), ar = bar(s.arp, b), ld = bar(s.lead, b);
    if (g && note(g[i])) { const n = held(g, i); chord(t, parseInt(g[i], 36) + k, n === 1 ? step * 0.8 : step * n, bus); if (s.kickOnChug && g[i] === '0') kick(t, 0.9, bus.out); }
    if (pd && note(pd[i])) pad(t, parseInt(pd[i], 36) + k, step * held(pd, i), bus.out);
    if (ar && note(ar[i])) pluck(t, parseInt(ar[i], 36) + k, bus.out);
    if (ld && note(ld[i])) lead(t, parseInt(ld[i], 36) + k, step * held(ld, i), bus.out);
    const ch = bar(s.choir, b), bl = bar(s.bell, b);
    if (ch && note(ch[i])) { const r = parseInt(ch[i], 36); choir(t, r + k, step * held(ch, i), (s.minor || []).includes(r), bus.out); }
    if (bl && note(bl[i])) bell(t, parseInt(bl[i], 36) + k, bus.out);
    const kk = hit(bar(s.kick, b)?.[i]), sn = hit(bar(s.snare, b)?.[i]), hh = hit(bar(s.hat, b)?.[i]);
    if (kk) kick(t, 0.9 * kk, bus.out);
    if (sn) snare(t, sn, bus.out);
    if (hh) hat(t, 0.12 * hh, bus.out);
    if (s.crash && i === 0 && b % s.crash === 0) { crash(t, bus.out); kick(t, 1, bus.out); }
    p.step++; p.next += step;
  }

  function pump() {
    if (cur) while (cur.next < ac.currentTime + LOOK) playStep(cur);
  }

  function fadeOut(p, secs = 1.2) {
    if (!p) return;
    p.bus.out.gain.cancelScheduledValues(ac.currentTime);
    p.bus.out.gain.setValueAtTime(p.bus.out.gain.value, ac.currentTime); p.bus.out.gain.linearRampToValueAtTime(0, ac.currentTime + secs);
    setTimeout(() => p.bus.out.disconnect(), (secs + LOOK + 0.5) * 1000);
  }
  function play(name, at) {                        // start a track from its first bar at audio time `at`
    const s = song(name); if (!s) return null;
    return { name, song: s, bus: makeBus(s.vol), step: 0, next: at };
  }

  function scheduleBuild(bus, buildAt, dropAt) {   // the intro's quiet, rising build before the drop
    const t0 = Math.max(buildAt, ac.currentTime), len = dropAt - t0, dest = bus.build, STEP = 60 / SONGS.intro.bpm / 4;
    if (len < 0.2) return;
    const drone = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(110, t0); lp.frequency.exponentialRampToValueAtTime(1600, dropAt);
    drone.gain.setValueAtTime(0.0001, t0); drone.gain.exponentialRampToValueAtTime(0.5, dropAt - 0.05); drone.gain.linearRampToValueAtTime(0, dropAt);
    for (const f of [D2 / 2, D2, D2 * 1.005]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t0); o.stop(dropAt + 0.05); }
    lp.connect(drone); drone.connect(dest);
    const n = noise(), bp = ac.createBiquadFilter(), ng = ac.createGain();       // the riser
    n.loop = true; bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(300, t0); bp.frequency.exponentialRampToValueAtTime(7000, dropAt);
    ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.35, dropAt - 0.02); ng.gain.linearRampToValueAtTime(0, dropAt);
    n.connect(bp); bp.connect(ng); ng.connect(dest); n.start(t0); n.stop(dropAt + 0.05);
    const beat = STEP * 4;                          // a heartbeat kick counting in, getting louder, then a snare roll
    for (let k = 1; dropAt - k * beat > t0; k++) kick(dropAt - k * beat, 0.25 + 0.5 / k, dest);
    for (let k = 1; k <= 4; k++) snare(dropAt - k * STEP, 0.2 + 0.2 * (5 - k), dest);
  }

  addEventListener('keydown', e => {
    if (e.code !== 'KeyN' || e.repeat) return;
    muted = !muted;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.42, ac.currentTime, 0.1);
  });

  return {
    start(buildAt, dropAt) {                       // the intro: build from buildAt, drop at dropAt
      if (!AC) return; if (!ac) setup();
      fadeOut(cur, 0.3);
      cur = play('intro', dropAt); scheduleBuild(cur.bus, buildAt, dropAt);
      cur.bus.out.gain.setValueAtTime(0.66, dropAt); cur.bus.out.gain.linearRampToValueAtTime(1, dropAt + 2); // sits under the laugh, then opens up
    },
    dropNow() {                                    // the intro was skipped: cut the build and drop straight in
      if (!AC) return; if (!ac) setup();
      const now = ac.currentTime + 0.05;
      if (cur && cur.name === 'intro' && cur.next <= now) return;   // already dropped
      fadeOut(cur, 0.05); cur = play('intro', now);
    },
    want(name) {                                   // game.js, every frame: the track that should be playing (undefined: leave it)
      if (name === undefined || !AC || AC.state !== 'running') return;
      if (!ac) setup();
      if ((cur ? cur.name : null) === name) return;
      fadeOut(cur); cur = name ? play(name, ac.currentTime + 0.15) : null;
    },
  };
})();
