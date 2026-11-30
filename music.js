// The intro / title music: an original heavy track synthesised with Web Audio (no files).
// A quiet, rising build while Morty names himself, then the drop the moment the title lands: low distorted
// palm-muted chugs on a drop-D power chord, kick locked to the chugs, snare on 2 and 4. It loops on the title
// screen and fades out when a level starts. intro.js drives it: Music.start(buildAt, dropAt), Music.dropNow().
const Music = (() => {
  const BPM = 135, STEP = 60 / BPM / 4;           // one 16th note
  const D2 = 73.42;                               // the low D everything is tuned to
  // the riff, one 16th per character: digits are semitones above D (palm-muted), '-' holds the note, '.' rests
  const RIFF = ['00.00.0.00.0.3-.', '00.00.0.00.0.1-6', '0.0.0.0.0000.3.5', '00.00.0.6-5-3-1-'];
  let ac, out, buildBus, dist, noiseBuf, buildAt = 0, dropAt = 0, nextStep = 0, step = 0, timer = 0, dropped = false, ending = false;

  function setup() {
    ac = AC; // game.js's AudioContext, made in the click that started the intro
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
    out = ac.createGain(); out.gain.value = 0.42; out.connect(comp); comp.connect(ac.destination);
    buildBus = ac.createGain(); buildBus.connect(out);
    dist = ac.createWaveShaper(); const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(x * 18) * 0.8; } // hard fuzz
    dist.curve = curve; dist.oversample = '4x';
    const cab = ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3200; cab.Q.value = 0.7;   // speaker cabinet roll-off
    const scoop = ac.createBiquadFilter(); scoop.type = 'peaking'; scoop.frequency.value = 700; scoop.gain.value = -8;
    const gtr = ac.createGain(); gtr.gain.value = 0.32;
    dist.connect(scoop); scoop.connect(cab); cab.connect(gtr); gtr.connect(out);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  const noise = () => { const n = ac.createBufferSource(); n.buffer = noiseBuf; return n; };
  function env(g, t, peak, attack, len) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); }

  function kick(t, vol = 1, dest = out) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env(g, t, vol, 0.003, 0.35); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
  }
  function snare(t, vol = 1, dest = out) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    env(g, t, 0.7 * vol, 0.002, 0.2); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.25);
    const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 190;
    env(og, t, 0.4 * vol, 0.002, 0.1); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.12);
  }
  function hat(t, vol = 0.12) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 8000; env(g, t, vol, 0.001, 0.05);
    n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + 0.06);
  }
  function crash(t, vol = 0.35) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 4000; env(g, t, vol, 0.003, 2.2);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 2.3);
  }
  function chord(t, semis, len, vol = 1) {                 // a power chord: root, fifth, octave, two strings slightly apart
    const g = ac.createGain(), f = D2 * Math.pow(2, semis / 12);
    g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len * 0.85, 0.02);
    for (const [mult, det] of [[1, -6], [1, 6], [1.4983, 0], [2, 4]]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mult; o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + len + 0.1);
    }
    g.connect(dist);
  }

  function scheduleBuild() {                                // everything before the drop, on buildBus so a skip can cut it
    const t0 = Math.max(buildAt, ac.currentTime), len = dropAt - t0;
    if (len < 0.2) return;
    const drone = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(110, t0); lp.frequency.exponentialRampToValueAtTime(1600, dropAt);
    drone.gain.setValueAtTime(0.0001, t0); drone.gain.exponentialRampToValueAtTime(0.5, dropAt - 0.05); drone.gain.linearRampToValueAtTime(0, dropAt);
    for (const f of [D2 / 2, D2, D2 * 1.005]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t0); o.stop(dropAt + 0.05); }
    lp.connect(drone); drone.connect(buildBus);
    const n = noise(), bp = ac.createBiquadFilter(), ng = ac.createGain();       // the riser
    n.loop = true; bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(300, t0); bp.frequency.exponentialRampToValueAtTime(7000, dropAt);
    ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.35, dropAt - 0.02); ng.gain.linearRampToValueAtTime(0, dropAt);
    n.connect(bp); bp.connect(ng); ng.connect(buildBus); n.start(t0); n.stop(dropAt + 0.05);
    const beat = STEP * 4;                                   // a heartbeat kick counting in, getting louder, then a snare roll
    for (let k = 1; dropAt - k * beat > t0; k++) kick(dropAt - k * beat, 0.25 + 0.5 / k, buildBus);
    for (let k = 1; k <= 4; k++) snare(dropAt - k * STEP, 0.2 + 0.2 * (5 - k), buildBus);
  }

  function pump() {                                         // schedules the riff a little ahead of the audio clock
    if (!dropped) return;
    if (!ending && typeof mode !== 'undefined' && mode !== 'title') { // a level started: fade the music away
      ending = true; out.gain.setTargetAtTime(0, ac.currentTime, 0.4); setTimeout(() => clearInterval(timer), 3000); return;
    }
    while (nextStep < ac.currentTime + 1.2) {
      const bar = RIFF[Math.floor(step / 16) % RIFF.length], i = step % 16, c = bar[i], t = nextStep;
      if (c !== '.' && c !== '-') {
        let len = 1; while (i + len < 16 && bar[i + len] === '-') len++;
        chord(t, +c, len === 1 ? STEP * 0.8 : STEP * len, 1);
        if (c === '0') kick(t, 0.9);
      }
      if (i === 4 || i === 12) snare(t);
      if (i % 2 === 0) hat(t);
      if (step % 64 === 0) { crash(t); kick(t, 1); }
      step++; nextStep += STEP;
    }
  }

  return {
    start(build, drop) {
      if (!AC) return; if (!ac) setup(); buildAt = build; dropAt = drop; scheduleBuild();
      out.gain.setValueAtTime(0.28, drop); out.gain.linearRampToValueAtTime(0.42, drop + 2); // sits under the laugh, then opens up
      nextStep = dropAt; dropped = true; clearInterval(timer); timer = setInterval(pump, 100); pump();
    },
    dropNow() {                                             // skipped: cut the build and drop straight in
      if (!AC) return; if (!ac) setup();
      const now = ac.currentTime + 0.05;
      if (dropped && dropAt <= now) return;                 // already dropped
      buildBus.gain.setTargetAtTime(0, ac.currentTime, 0.02);
      const fresh = ac.createGain(); fresh.connect(out); buildBus = fresh;
      dropAt = now; nextStep = now; step = 0; dropped = true; clearInterval(timer); timer = setInterval(pump, 100); pump();
    },
  };
})();
