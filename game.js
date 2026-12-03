'use strict';
// EVIL HORSE GAME: a raycaster at 320x200. Plain scripts (no modules) so index.html opens straight from disk.

// Screen is SW x SH; the 3D view (W x VH) is rendered offscreen and sits at VX,VY inside the frame drawn by ui.js.
const SW = 320, SH = 200, W = 244, VH = 184, VX = 52, VY = 8, HALF = VH / 2, PLANE = 0.66;
const cv = document.getElementById('game'), screenCtx = cv.getContext('2d');
const view = document.createElement('canvas'); view.width = W; view.height = VH;
const viewCtx = view.getContext('2d');
let ctx = screenCtx; // everything draws through ctx; render() points it at the view and back
// Scenery sprites (drawn in makeProps) that block walking. r: collision radius, size: drawn height, lamp: lights the ground around it.
const PROPS = {
  L: { sprite: 'lamp', r: 0.12, size: 2.7, lamp: true },     // streetlight
  n: { sprite: 'bin', r: 0.25, size: 0.75 },                 // wheelie bin
  o: { sprite: 'bale', r: 0.45, size: 0.95 },                // round hay bale
  k: { sprite: 'barrel', r: 0.28, size: 0.7 },               // barrel
  c: { sprite: 'scarecrow', r: 0.18, size: 1.7 },            // scarecrow
  u: { sprite: 'pumpkin', r: 0.2, size: 0.38 },              // pumpkin
  F: { sprite: 'fire', r: 0.35, size: 0.7, lamp: true },     // campfire
  j: { sprite: 'log', r: 0.4, size: 0.45 },                  // fallen log
  v: { sprite: 'stump', r: 0.28, size: 0.42 },               // tree stump
  q: { sprite: 'mushrooms', r: 0.12, size: 0.32 },           // mushrooms
};
// Wall letters come from SOLID_CHARS in level.js (written by tools/make_levels.py, also read by tools/check_level.js), minus the props,
// which become sprites. Value: the texture used when a level's `walls` doesn't name one. G is the boss gate, X the exit.
const SOLID = Object.fromEntries([...SOLID_CHARS].filter(c => !PROPS[c] && c !== 'Y').map(c => [c, c === 'X' ? 'exit' : c === 'G' ? 'wall6' : 'bark']));

// name: [path, shrink-to width, height]  (shrinking is what makes it look cheap)
const SRC = {
  wall6: ['assets/sprites/gate.png', 64, 64],                               // the locked boss gate, with the token's emblem
  exit: ['assets/sprites/exit_wall.png', 64, 64],
  floor: ['assets/textures/ground/burned_ground_01.jpg', 64, 64],
  sky: ['assets/textures/sky/evil_sky.png', 1024, 512], // tools/make_evil_sky.py: hell sky with the face as the sun
  bark: ['assets/textures/bark/bark_brown_02.jpg'], bottle: ['assets/ui/bottle.png'], oil: ['assets/ui/oil.png'], frame: ['assets/ui/frame.png'], silhouette: ['assets/ui/silhouette.png'], // full-resolution, for the crisp UI (ui.js)
  xhair: ['assets/ui/xhair.png'], // the red crosshair, drawn crisp by ui.js
  tree1: ['assets/sprites/tree1.png'], tree2: ['assets/sprites/tree2.png'], tree3: ['assets/sprites/tree3.png'], tree4: ['assets/sprites/tree4.png'],
  boss: ['assets/sprites/boss.png'], whatsapp: ['assets/sprites/whatsapp_horse.png'], sitting: ['assets/sprites/sitting_horse.png'], token: ['assets/ui/token.png'], // the huge horse, WhatsApp Horse (the final boss) and the Evil Token (crisp, ui.js)
  ibiza: ['assets/sprites/ibiza.png'], celsius: ['assets/sprites/celsius.png'], health: ['assets/sprites/health.png'], ammo: ['assets/sprites/ammo.png'], fireball: ['assets/sprites/fireball.png'],
};
for (const [name, sheet] of Object.entries(SPRITE_SHEETS)) SRC['sheet_' + name] = [sheet.image]; // from assets/sprites/sprites.js
for (const l of LEVELS) {                            // per-level wall and floor textures, keyed by path
  for (const [c, spec] of Object.entries(l.walls || {})) { const p = spec.split('|')[0], k = Math.min(4, l.tile?.[c] || 1); if (!SRC[p] || SRC[p][1] < 64 * k) SRC[p] = [p, 64 * k, 64 * k]; }
  for (const p of [l.floor, ...Object.values(l.floors || {})]) if (p) { const f = p.split('|')[0]; SRC[f] = SRC[f] || [f, 64, 64]; }
}

const IMG = {};
function toCanvas(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0, w, h); return c;
}
function missing(w, h) { // magenta checker if a file fails to load
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = (x + y) % 16 ? '#f0f' : '#000'; g.fillRect(x, y, 8, 8); }
  return c;
}
function wallDeco(spec) { // a wall texture with something painted on it: 'windows' = one lit, four-pane window per cell
  const [path, deco] = spec.split('|'), src = IMG[path], c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'), u = c.width / 64; g.drawImage(src, 0, 0);
  if (deco === 'windows') {
    g.fillStyle = '#3a2412'; g.fillRect(18 * u, 14 * u, 28 * u, 30 * u);                       // frame
    const glow = g.createLinearGradient(0, 17 * u, 0, 41 * u); glow.addColorStop(0, '#ffd780'); glow.addColorStop(1, '#d9822b');
    g.fillStyle = glow; g.fillRect(21 * u, 17 * u, 22 * u, 24 * u);                              // warm light inside
    g.fillStyle = '#3a2412'; g.fillRect(31 * u, 17 * u, 2 * u, 24 * u); g.fillRect(21 * u, 28 * u, 22 * u, 2 * u);   // glazing bars
    g.fillStyle = '#2a1a0c'; g.fillRect(16 * u, 44 * u, 32 * u, 3 * u);                         // sill
  }
  return c;
}
function makeProps() { // streetlight, wheelie bin and hay bale sprites, drawn here rather than loaded
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; };
  IMG.lamp = mk(48, 200, g => {
    const glow = g.createRadialGradient(34, 26, 0, 34, 26, 22); glow.addColorStop(0, 'rgba(255,235,160,1)'); glow.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = glow; g.fillRect(8, 0, 40, 54);
    g.fillStyle = '#26262a'; g.fillRect(10, 18, 5, 178); g.fillRect(7, 190, 11, 10); g.fillRect(10, 16, 26, 4); g.fillStyle = '#3c3c44'; g.fillRect(25, 13, 18, 9);
    g.fillStyle = '#fff6cc'; g.fillRect(27, 22, 14, 3);
  });
  IMG.bin = mk(40, 56, g => {
    g.fillStyle = '#1d4a24'; g.fillRect(4, 10, 32, 42); g.fillStyle = '#16381b'; g.fillRect(2, 6, 36, 6); g.fillStyle = '#2b6a34'; g.fillRect(6, 14, 4, 34);
    g.fillStyle = '#111'; g.beginPath(); g.arc(9, 52, 4, 0, 7); g.arc(31, 52, 4, 0, 7); g.fill();
  });
  IMG.barrel = mk(40, 54, g => {
    g.fillStyle = '#6b3f1d'; g.beginPath(); g.ellipse(20, 27, 17, 26, 0, 0, 7); g.fill(); g.fillStyle = '#7d4c25'; g.fillRect(6, 3, 28, 48);
    g.fillStyle = '#8f5a2e'; g.fillRect(10, 3, 5, 48); g.fillStyle = '#3b3b3b'; for (const y of [8, 24, 42]) g.fillRect(4, y, 32, 3);
  });
  IMG.scarecrow = mk(64, 120, g => {
    g.fillStyle = '#5a3a1a'; g.fillRect(30, 20, 5, 100); g.fillRect(4, 44, 56, 5);                // post and crossbar
    g.fillStyle = '#8a1e1e'; g.fillRect(18, 40, 28, 34); g.fillStyle = '#5c1010'; for (let i = 18; i < 46; i += 7) g.fillRect(i, 40, 2, 34); for (let j = 44; j < 74; j += 8) g.fillRect(18, j, 28, 2); // plaid shirt
    g.fillStyle = '#d8b84a'; for (const [x, y] of [[4, 48], [58, 48], [22, 74], [40, 74]]) g.fillRect(x - 2, y, 4, 8);   // straw tufts
    g.fillStyle = '#c9ad7a'; g.beginPath(); g.arc(32, 28, 11, 0, 7); g.fill();                    // sack head
    g.fillStyle = '#111'; g.fillRect(27, 25, 3, 3); g.fillRect(35, 25, 3, 3); g.fillRect(27, 33, 11, 2);
    g.fillStyle = '#3d2a14'; g.fillRect(17, 16, 30, 4); g.fillRect(23, 6, 18, 11);                // hat
  });
  IMG.pumpkin = mk(44, 32, g => {
    g.fillStyle = '#d9661a'; g.beginPath(); g.ellipse(22, 19, 20, 13, 0, 0, 7); g.fill();
    g.strokeStyle = '#a3470d'; g.lineWidth = 2; for (const x of [12, 22, 32]) { g.beginPath(); g.ellipse(x, 19, 6, 12, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#3f6b1f'; g.fillRect(20, 2, 4, 7);
  });
  IMG.fire = mk(56, 56, g => {
    const glow = g.createRadialGradient(28, 36, 0, 28, 36, 28); glow.addColorStop(0, 'rgba(255,170,60,0.9)'); glow.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = glow; g.fillRect(0, 8, 56, 48);
    g.fillStyle = '#4a2c14'; g.save(); g.translate(28, 49); g.rotate(0.35); g.fillRect(-22, -3, 44, 6); g.rotate(-0.7); g.fillRect(-22, -3, 44, 6); g.restore();
    for (const [c, w, h] of [['#ff5a00', 16, 30], ['#ffb000', 10, 22], ['#fff0a0', 5, 12]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(28 - w, 48); g.quadraticCurveTo(28 - w, 48 - h * 0.6, 28, 48 - h); g.quadraticCurveTo(28 + w, 48 - h * 0.6, 28 + w, 48); g.fill();
    }
  });
  IMG.log = mk(96, 30, g => {
    g.fillStyle = g.createPattern(IMG['assets/textures/forest/moss_wood.jpg'] || IMG.bark, 'repeat'); g.fillRect(8, 4, 82, 24);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(8, 22, 82, 6); g.fillStyle = '#c9a36b'; g.beginPath(); g.ellipse(10, 16, 7, 12, 0, 0, 7); g.fill();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 1.5; for (const r of [3, 6, 9]) { g.beginPath(); g.ellipse(10, 16, r * 0.6, r, 0, 0, 7); g.stroke(); }
  });
  IMG.stump = mk(48, 36, g => {
    g.fillStyle = g.createPattern(IMG.bark, 'repeat'); g.fillRect(6, 10, 36, 26); g.beginPath(); g.moveTo(2, 36); g.lineTo(8, 26); g.lineTo(8, 36); g.moveTo(46, 36); g.lineTo(40, 26); g.lineTo(40, 36); g.fill();
    g.fillStyle = '#c9a36b'; g.beginPath(); g.ellipse(24, 10, 18, 7, 0, 0, 7); g.fill();
    g.strokeStyle = '#8a6a3a'; for (const r of [5, 10, 15]) { g.beginPath(); g.ellipse(24, 10, r, r * 0.38, 0, 0, 7); g.stroke(); }
  });
  IMG.mushrooms = mk(48, 34, g => {
    for (const [x, y, r] of [[14, 16, 10], [32, 12, 13], [41, 22, 6]]) {
      g.fillStyle = '#efe6d2'; g.fillRect(x - r * 0.25, y, r * 0.5, 34 - y);
      g.fillStyle = '#c4161c'; g.beginPath(); g.ellipse(x, y, r, r * 0.6, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#fff'; for (const [dx, dy] of [[-0.4, -0.25], [0.2, -0.4], [0.45, -0.1]]) g.fillRect(x + dx * r, y + dy * r, 2, 2);
    }
  });
  IMG.bale = mk(64, 46, g => {
    g.fillStyle = g.createPattern(IMG['assets/textures/farm/reed_roof_04.jpg'] || IMG.floor, 'repeat'); g.beginPath(); g.ellipse(32, 23, 31, 22, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(70,50,10,0.55)'; g.lineWidth = 2; for (let r = 6; r < 22; r += 5) { g.beginPath(); g.ellipse(32, 23, r * 1.4, r, 0, 0, 7); g.stroke(); }
  });
}
function tintSheet(src, color) { // the mini (blue) and green horses: the horse sheet washed over with a colour
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.72; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c;
}
const loaded = Promise.all(Object.entries(SRC).map(([name, [path, w, h]]) => new Promise(done => {
  const img = new Image();
  img.onload = () => { IMG[name] = toCanvas(img, w || img.width, h || img.height); done(); };
  img.onerror = () => { console.warn('missing texture', path); IMG[name] = missing(w || 64, h || 64); done(); };
  img.src = path;
})));

// ---------- sound (synth, no files) ----------
let AC;
const FILES = { shot: ['assets/audio/gun.mp3', 0.8, 0], neigh: ['assets/audio/neigh.mp3', 0.6, 0.25], ibiza: ['assets/audio/ibiza.mp3', 1, 0] }; // path, volume, min seconds between plays
const SND = {}; for (const [k, [path]] of Object.entries(FILES)) SND[k] = Object.assign(new Audio(path), { preload: 'auto' });
function sfx(kind, vol = 1) {
  if (!AC) return;
  if (kind === 'ding' || kind === 'ring') {                                          // a message pop (two quick rising notes) / an incoming call (a trilling ring)
    const t = AC.currentTime, notes = kind === 'ding' ? [[0, 988], [0.07, 1319]] : Array.from({ length: 16 }, (_, i) => [Math.floor(i / 4) * 0.32 + (i % 4) * 0.05, i % 2 ? 1175 : 880]);
    for (const [at, f] of notes) {
      const o = AC.createOscillator(), g = AC.createGain(); o.type = kind === 'ding' ? 'sine' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.22 * vol, t + at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + at + (kind === 'ding' ? 0.18 : 0.06));
      o.connect(g); g.connect(AC.destination); o.start(t + at); o.stop(t + at + 0.2);
    }
    return;
  }
  if (kind === 'boom') {                                                             // a bottle going off: the gunshot slowed right down, plus a low rumble
    const c = SND.shot.cloneNode(); c.volume = Math.min(1, vol); c.playbackRate = 0.45; c.preservesPitch = false; c.play().catch(() => {});
    kind = 'die';
  }
  if (FILES[kind]) {                                                                 // the real sound files; the rest are synthesised below
    const [, level, gap] = FILES[kind], now = clock(), a = SND[kind];
    if (now - (a.last || -99) < gap) return;
    a.last = now; const c = a.cloneNode(); c.volume = Math.min(1, level * vol * (kind === 'shot' && P.weapon === 'pistol' ? 0.6 : 1)); c.playbackRate = kind === 'shot' && P.weapon === 'pistol' ? 1.5 : 1; c.play().catch(() => {}); return;
  }
  const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
  const env = (peak, len) => { g.gain.setValueAtTime(peak * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); };
  const o = AC.createOscillator(); o.connect(g);
  const f = o.frequency;
  if (kind === 'hurt') { o.type = 'square'; f.setValueAtTime(160, t); f.exponentialRampToValueAtTime(50, t + 0.25); env(0.25, 0.25); }
  else if (kind === 'die') { o.type = 'sawtooth'; f.setValueAtTime(420, t); f.exponentialRampToValueAtTime(60, t + 0.9); env(0.18, 0.9); }
  else if (kind === 'pickup') { o.type = 'square'; f.setValueAtTime(600, t); f.exponentialRampToValueAtTime(1400, t + 0.12); env(0.1, 0.15); }
  else if (kind === 'jump') { o.type = 'triangle'; f.setValueAtTime(220, t); f.exponentialRampToValueAtTime(700, t + 0.18); env(0.2, 0.22); } // boing
  else if (kind === 'laser') { o.type = 'square'; f.setValueAtTime(1600, t); f.exponentialRampToValueAtTime(260, t + 0.12); env(0.08, 0.13); } // pew
  else if (kind === 'charge') { o.type = 'sine'; f.setValueAtTime(200, t); f.exponentialRampToValueAtTime(1100, t + 0.6); env(0.12, 0.62); } // a laser horse powering up
  else if (kind === 'siren') { o.type = 'sawtooth'; f.setValueAtTime(520, t); f.linearRampToValueAtTime(980, t + 0.3); f.linearRampToValueAtTime(520, t + 0.6); g.gain.setValueAtTime(0.12 * vol, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.62); } // a boss is coming
  else if (kind === 'punch') { o.type = 'triangle'; f.setValueAtTime(170, t); f.exponentialRampToValueAtTime(45, t + 0.12); env(0.5, 0.14); } // a whoosh-thud
  else if (kind === 'spit') { o.type = 'triangle'; f.setValueAtTime(900, t); f.exponentialRampToValueAtTime(200, t + 0.3); env(0.15, 0.3); }
  else { o.type = 'square'; f.value = 90; env(0.1, 0.06); } // click (empty)
  o.start(t); o.stop(t + 1);
}
function initAudio() {
  if (AC) return AC.resume();
  AC = new (window.AudioContext || window.webkitAudioContext)();
}

// ---------- world ----------
let map, P, things, mode = 'title', levelNo = 0, tokens = 0, bossSpawn = null, tokenAt = -99, msg = null;
let gunAt = -99; const GUN_SECS = 5;               // the shotgun's descent from the sky (freezes the game, like the token)
const TOKEN_SECS = 4.2;                              // how long the Evil Token animation freezes the game
const zbuf = new Float32Array(W), HITS = 6, hitD = new Float32Array(W * HITS), hitTop = new Float32Array(W * HITS), hitN = new Uint8Array(W); // per column: every wall the view ray met
const isHorse = t => t.kind === 'horse' || t.kind === 'firehorse' || t.kind === 'minihorse' || t.kind === 'greenhorse' || t.kind === 'laserhorse';
// Difficulty, picked on the title screen (and remembered). speed: horse speed multiplier; minSpeed: no horse slower than this (you
// run at 3.2); mini: the blue horses' speed; ammo / health: share of the ammo and oil pickups that appear; hp: horse health
// multiplier; dodge: how often a blue horse jumps a bullet; oilDrop: chance a dead horse leaves oil.
const DIFFS = {
  easy:    { label: 'EASY',    pistolCd: 0.42, speed: 0.75, minSpeed: 0,   mini: 2.6, ammo: 1,    health: 1,   hp: 1,   dodge: 0.15, oilDrop: 0.08, bossHp: 1,   bossSpeed: 1 },
  hard:    { label: 'HARD',    pistolCd: 0.65, speed: 1,    minSpeed: 0,   mini: 3.4, ammo: 0.6,  health: 1,   hp: 1,   dodge: 0.15, oilDrop: 0.08, bossHp: 1,   bossSpeed: 1 },
  extreme: { label: 'EXTREME', pistolCd: 0.65, speed: 1.35, minSpeed: 3.4, mini: 4.0, ammo: 0.4,  health: 0.5, hp: 1.5, dodge: 0.75, oilDrop: 0.03, bossHp: 1.3, bossSpeed: 1.15 },
};
const DIFF_ORDER = ['easy', 'hard', 'extreme'];
let DIFF = 'hard'; try { if (DIFFS[localStorage.getItem('evil-horse-difficulty')]) DIFF = localStorage.getItem('evil-horse-difficulty'); } catch {}
const D = () => DIFFS[DIFF];
const hpOf = n => Math.ceil(n * D().hp);                   // a horse's health on this difficulty
function setDifficulty(name) { DIFF = name; try { localStorage.setItem('evil-horse-difficulty', name); } catch {} }
const isEnemy = t => isHorse(t) || t.kind === 'boss';
const clock = () => performance.now() / 1000;
function say(text, secs = 2.5, delay = 0) { msg = { text, from: clock() + delay, until: clock() + delay + secs }; } // banner drawn by ui.js

let RUN = { start: 0, kills: 0, deaths: 0, bosses: 0, time: 0, sudo: [] }, winAt = -99;   // the whole run's stats, for the win screen (ui.js)
let tokensBase = 0;                                  // tokens held when the current level began, so dying and replaying cannot farm extras
function reset(next) { // next: carry health and ammo into the next level
  if (next) tokensBase = tokens; else tokens = tokensBase;
  const hp = next ? Math.max(P.hp, 75) : 100, ammo = next ? Math.max(P.ammo, 20) : 20, bullets = next ? Math.max(P.bullets, 50) : 50;
  map = LEVELS[levelNo].map.map(r => r.split(''));
  P = { x: 0, y: 0, dx: 1, dy: 0, px: 0, py: PLANE, hp, ammo, bullets, cd: 0, flash: 0, hurt: 0, glow: 0, bob: 0, kills: 0, total: 0, gotToken: false, bossDead: false, weapon: levelNo >= 2 ? 'shotgun' : 'pistol', hasShotgun: levelNo >= 2, totem: !!next && P.totem, safe: 0, bottles: next ? P.bottles || 0 : 0, throwCd: 0, flashBoom: 0 }; // totem: a held Seat Ibiza, kept between levels
  things = []; bossSpawn = null; tokenAt = -99; bossIntroAt = -99;
  gunAt = -99;                                       // GABES shotgun comes in GABE's cutscene (gabe.js) at the end of the level 2 boss fight
  P.gateOpen = !map.some(r => r.includes('G'));
  say(LEVELS[levelNo].name + (levelNo === 2 ? ' - 1/2 SWAP GUNS' : ''), 3);
  map.forEach((row, y) => row.forEach((c, x) => {
    const at = { x: x + 0.5, y: y + 0.5 };
    if (c === 'P') Object.assign(P, at);
    else if (c === 'Z') bossSpawn = at;
    else if (c === 'h') things.push({ ...at, kind: 'horse', hp: hpOf(2), size: 0.8 }); // hp = hits: the pistol does 1 a shot, the shotgun 3; size = drawn height only
    else if (c === 'f') things.push({ ...at, kind: 'firehorse', hp: hpOf(3), size: 0.8 });
    else if (c === 'g') things.push({ ...at, kind: 'greenhorse', hp: hpOf(6), size: 1.6 }); // green horse: level 3 only
    else if (c === 'm') things.push({ ...at, kind: 'minihorse', hp: hpOf(1), size: 0.4 }); // blue mini horse: only on maps from level 2
    else if (c === '+') { if (Math.random() < D().health) things.push({ ...at, kind: 'health', size: 0.42 }); } // the 5W-30 oil can (fewer on extreme)
    else if (c === 'a') { if (Math.random() < D().ammo) things.push({ ...at, kind: 'ammo', size: 0.35 }); }   // shotgun shells (fewer on hard and extreme)
    else if (c === 'Y') things.push({ x: at.x + (Math.random() - 0.5) * 0.4, y: at.y + (Math.random() - 0.5) * 0.4, kind: 'prop', r: 0.28, sprite: 'tree' + (1 + Math.floor(Math.random() * 4)), size: 2.4 + Math.random() * 1.4 });  // a tree sprite
    else if (PROPS[c]) things.push({ ...at, kind: 'prop', ...PROPS[c] });
    else if (c === 'b') { if (Math.random() < D().ammo) things.push({ ...at, kind: 'bullets', size: 0.3 }); }  // pistol bullets: much more common
    else if (c === 'I') things.push({ ...at, kind: 'ibiza', size: 0.6 });  // the Seat Ibiza: a totem of undying
    else return;
    row[x] = '.';
  }));
  for (const t of things) if (isHorse(t)) Object.assign(t, { state: 'idle', cd: 1, pain: 0, attack: 0, anim: Math.random() * 2, vx: 0, vy: 0 });
  P.total = things.filter(isHorse).length; trees = things.filter(t => t.kind === 'prop');
  const free = [...roomOf(P)].map(k => k.split(',').map(Number))                   // two Celsius cans, somewhere you can walk to before the boss gate
    .filter(([x, y]) => map[y][x] === '.' && Math.hypot(x + 0.5 - P.x, y + 0.5 - P.y) > 4 && !hitTree(x + 0.5, y + 0.5, 0.3) && !things.some(t => Math.floor(t.x) === x && Math.floor(t.y) === y));
  for (let i = 0; i < 2 && free.length; i++) { const [x, y] = free.splice(Math.floor(Math.random() * free.length), 1)[0]; things.push({ x: x + 0.5, y: y + 0.5, kind: 'celsius', size: 0.45 }); }
  SNAP = null;
  buildFloor(things.filter(t => t.lamp));
}

// Celsius: a can you pick up (one at a time) and drink with C for 10 seconds of speed.
const BOOST = { secs: 10, speed: 1.6 };
function drinkCelsius() {
  if (mode !== 'play' || !P.celsius) return;
  P.celsius = false; P.boost = BOOST.secs; P.glow = 0.4; sfx('pickup'); say('CELSIUS - LIVE FIT - SPEED FOR 10 SECONDS', 2);
}
// The sudo save: once a level's horses are all dead (and again as the boss door slams) the game snapshots everything. Die before the
// boss does and you can load it, once per level per run (RUN.sudo lists the levels where you did, for the win screen).
let SNAP = null;
function checkpoint() { SNAP = structuredClone({ map, P, things, tokens, gateCells }); }
const canSudo = () => SNAP && !RUN.sudo.includes(levelNo);
function sudoLoad() {
  ({ map, P, things, tokens, gateCells } = structuredClone(SNAP));
  trees = things.filter(t => t.kind === 'prop'); tokenAt = bossIntroAt = -99; miniKey = null;
  RUN.sudo.push(levelNo); P.safe = 1.5; P.hurt = 0;
  for (const k in keys) keys[k] = false;
  say('SUDO SAVE LOADED - LAST CHANCE', 3);
}

const blockedBy = (x, y) => { const c = map[Math.floor(y)]?.[Math.floor(x)]; return c === undefined ? '#' : (c in SOLID ? c : null); };
let trees = [];                                      // props (trees, streetlights, bins, bales): scenery sprites that block walking
const hitTree = (x, y, r) => trees.some(t => (x - t.x) ** 2 + (y - t.y) ** 2 < (r + t.r) ** 2);
function move(e, mx, my, r) { // slide along walls and trees; returns the wall char it bumped, if any
  const bx = mx && (blockedBy(e.x + mx + Math.sign(mx) * r, e.y) || hitTree(e.x + mx, e.y, r)); if (!bx) e.x += mx;
  const by = my && (blockedBy(e.x, e.y + my + Math.sign(my) * r) || hitTree(e.x, e.y + my, r)); if (!by) e.y += my;
  return bx || by;
}
// DDA; dist is along the ray in units of its length. Walks on past each wall while more(hit, count) says so (low walls do not hide
// what is behind them) and returns every wall it met, nearest first.
function castRays(ox, oy, rx, ry, more) {
  let mx = Math.floor(ox), my = Math.floor(oy), side = 0;
  const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
  const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
  let sdx = (rx < 0 ? ox - mx : mx + 1 - ox) * ddx, sdy = (ry < 0 ? oy - my : my + 1 - oy) * ddy;
  const hits = [];
  for (let i = 0; i < 64; i++) {
    if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
    const c = blockedBy(mx, my); if (!c && i < 63) continue;
    const dist = side === 0 ? sdx - ddx : sdy - ddy, hit = side === 0 ? oy + dist * ry : ox + dist * rx;
    hits.push({ dist, side, cell: c || '#', wallX: hit - Math.floor(hit), mx, my });
    if (!more || !more(hits[hits.length - 1], hits.length)) break;
  }
  return hits;
}
const wallH = c => LEVELS[levelNo].heights?.[c] ?? 1;
function castRay(ox, oy, rx, ry, over = 0) { const h = castRays(ox, oy, rx, ry, h => wallH(h.cell) < over); return h[h.length - 1]; } // first wall at least `over` high
function sees(a, b) {                                // eyes (and shots) pass over walls lower than 0.75: fences, stone walls, hedges
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  return castRay(a.x, a.y, dx / d, dy / d, 0.75).dist > d;
}

// ---------- gameplay ----------
function damage(n) {
  if (mode !== 'play' || P.safe > 0) return;
  P.hp -= n; P.hurt = 0.6; P.safe = 0.35; sfx('hurt');                             // a moment of mercy after every hit, so a pack can't shred you in one go
  if (P.hp <= 0 && P.totem) { P.totem = false; P.hp = 100; P.safe = 1.5; P.glow = 0.6; sfx('ibiza'); say('THE SEAT IBIZA SAVED YOU - TOTEM USED UP', 3); } // totem of undying
  else if (P.hp <= 0) { P.hp = 0; mode = 'dead'; RUN.deaths++; document.exitPointerLock?.(); }
}
function roomOf(p) { // every cell reachable from p while the gate is still shut: the boss's own area, where his waves must appear
  const seen = new Set([Math.floor(p.x) + ',' + Math.floor(p.y)]), q = [[Math.floor(p.x), Math.floor(p.y)]];
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = q[i][0] + dx, y = q[i][1] + dy;
    if (!seen.has(x + ',' + y) && !blockedBy(x + 0.5, y + 0.5)) { seen.add(x + ',' + y); q.push([x, y]); }
  }
  return seen;
}
function awardToken() { // every horse is dead: you get the Evil Token, and the boss wakes up in his own arena
  P.gotToken = true; tokens++; tokenAt = clock();
  [0, 0.18, 0.36, 0.7].forEach(ms => setTimeout(() => sfx('pickup'), ms * 1000));
  const final = levelNo === 2, hp = Math.round(BOSS_HP[levelNo] * D().bossHp);      // level 3's boss is WhatsApp Horse
  if (bossSpawn) things.push({ ...bossSpawn, room: roomOf(bossSpawn), kind: 'boss', name: final ? 'WHATSAPP HORSE' : levelNo === 0 ? 'CRYING HORSE' : 'SITTING HORSE', sprite: final ? 'whatsapp' : levelNo === 1 ? 'sitting' : 'boss',
    faces: final ? 'left' : levelNo === 1 ? 'right' : null,                       // photos that get flipped to face the way they move
    sz: final ? 7 : 4.6, size: final ? 7 : 4.6, hitR: final ? 2.4 : 0, final,
    speed: (1.8 + 0.3 * levelNo) * D().bossSpeed, dmg: 35, hp, maxhp: hp, state: 'chase', waves: 0, nWaves: LEVEL_WAVES[levelNo].length, pain: 0, cd: 1.5, path: null, repath: 0, vx: 0, vy: 0, anim: 0, z: 0 });
  say('TAKE THE TOKEN TO THE BOSS GATE', 3, TOKEN_SECS);
  checkpoint();
}
let gateCells = [];
function setGate(ch) { gateCells.forEach(([x, y]) => map[y][x] = ch); }
function openGate() { // the Evil Token opens the boss area; the boss (already waiting inside) wakes up
  P.gateOpen = true; gateCells = []; map.forEach((r, y) => r.forEach((c, x) => { if (c === 'G') { r[x] = '.'; gateCells.push([x, y]); } }));
  sfx('neigh', 1);
  bossIntroAt = clock();                                                            // the boss's entrance (ui.js bossIntro), with its sounds:
  sfx('siren'); setTimeout(() => sfx('siren'), 650); setTimeout(() => sfx('boom'), 1300); setTimeout(() => { sfx('boom'); sfx('neigh', 1); }, 2400);
  if (levelNo === 2) [2.6, 2.85].forEach(s => setTimeout(() => sfx('ding'), s * 1000));
  say(levelNo === 2 ? 'THE TOKEN OPENS THE GATE - YOU HAVE 1 NEW MESSAGE' : 'THE TOKEN OPENS THE GATE - SOMETHING HUGE WAKES UP', 3, BOSS_INTRO_SECS);
}
const PHASE_SECS = 2.6, BEAM_AT = 1.4, BEAM_SECS = 1;   // a boss stage break: he flashes (can't act or be hurt) for PHASE_SECS; the wave beams down when BEAM_AT is left
function hurtHorse(t, n) {
  if (t.phase > 0 || t.beam > 0 || t.hidden) return;                                            // flashing boss / horses still beaming in can't be hurt
  if (t.kind === 'boss' && !t.minion && !P.gateShut) return;                       // nor can a boss you shoot through the open gate (his wave would chase you out)
  t.hp -= n; t.state = 'chase';
  const lim = t.maxhp * (1 - (t.waves + 1) / (t.nWaves + 1));                      // the health where this boss's next stage ends
  if (t.kind === 'boss' && !t.minion && t.waves < t.nWaves && t.hp <= lim) {
    t.hp = lim; t.phase = PHASE_SECS; t.cd = 1; sfx('neigh', 1);
    const type = WAVE_TYPES[LEVEL_WAVES[levelNo][t.waves]];
    if (t.final) { ++t.waves; sfx('ding'); say(`WHATSAPP HORSE ADDED ${type.label} TO THE GROUP`, PHASE_SECS); }
    else say(`WAVE ${++t.waves} - ${type.meet === levelNo ? 'MEET THE ' : ''}${type.label}`, PHASE_SECS);
  } else if (t.hp <= 0) {
    t.state = 'dead'; sfx('die'); if (t.kind !== 'boss') { dropLoot(t); RUN.kills++; } else if (!t.minion) RUN.bosses++;
    if (t.kind === 'boss') { if (!t.minion) { P.bossDead = true; P.gateShut = false; setGate('.'); things.forEach(m => { if (m.minion) m.state = 'dead'; }); if (t.final) finalDeath(t); else say('THE DOORS ARE OPEN', 3); if (levelNo === 1 && !P.hasShotgun) setTimeout(() => { if (mode === 'play' || mode === 'paused') Gabe.start(); }, 1800); } }
    else if (!t.minion && ++P.kills === P.total) awardToken();
  } else {
    t.pain = 0.25; if (Math.random() < 0.4) sfx('neigh', 0.7);
  }
}
// Loot: fire horses drop their Fireball whiskey half the time (throw it: F or right-click); any horse sometimes drops oil (health).
function dropLoot(t) {
  if (t.kind === 'firehorse' && Math.random() < 0.5) things.push({ x: t.x, y: t.y, kind: 'bottle', size: 0.4 });
  else if (Math.random() < D().oilDrop) things.push({ x: t.x + 0.2, y: t.y, kind: 'health', size: 0.42 });
}
const BOTTLES_MAX = 5, BLAST_R = 2.2, BLAST_HITS = 4;   // a thrown bottle explodes on whatever it hits: 4 hits to every horse nearby
function throwBottle() {
  if (mode !== 'play' || (P.throwCd || 0) > 0) return;
  if (!P.bottles) { say('NO WHISKEY - KILL FIRE HORSES FOR BOTTLES', 1.5); return; }
  P.bottles--; P.throwCd = 0.45; sfx('spit', 1);
  things.push({ kind: 'thrown', x: P.x + P.dx * 0.3, y: P.y + P.dy * 0.3, vx: P.dx * 7, vy: P.dy * 7, age: 0, size: 0.42, z: 0.4 });
}
function explode(x, y) {
  things.push({ kind: 'boom', x, y, age: 0, size: 0.6, z: 0 }); sfx('boom'); P.flashBoom = 0.25;
  for (const t of things) {
    if (!isEnemy(t) || t.state === 'dead' || t.hp <= 0 || t.phase > 0 || t.beam > 0 || t.hidden) continue;
    if (Math.hypot(t.x - x, t.y - y) > BLAST_R + (t.kind === 'boss' ? t.sz * 0.3 : 0)) continue;
    hurtHorse(t, t.kind === 'boss' ? BLAST_HITS * 60 : BLAST_HITS);              // to a boss, 4 hits is 4 pistol bullets' worth
  }
}

// The boss's waves, in order. Each level lists its own: level 1 has three, level 2 adds the green horse, level 3 has five and ends
// with two boss horses. A wave fires at evenly spaced health thresholds (75/50/25%, 80/60/40/20%, ...) and drops a little ammo.
const WAVE_TYPES = {
  horse: { kind: 'horse', n: 4, hp: 2, size: 0.8, label: 'HORSES' },
  fire: { kind: 'firehorse', n: 3, hp: 3, size: 0.8, label: 'FIRE HORSES' },
  mini: { kind: 'minihorse', n: 6, hp: 1, size: 0.4, label: 'MINI HORSES', meet: 0 },     // the farm boss introduces the blue horses
  green: { kind: 'greenhorse', n: 3, hp: 6, size: 1.6, label: 'GREEN HORSES', meet: 1 },  // the stable boss introduces the green ones
  laser: { kind: 'laserhorse', n: 3, hp: 5, size: 0.9, label: 'LASER HORSES' },           // WhatsApp Horse's last wave
  bosses: { kind: 'boss', n: 2, hp: 400, size: 3.4, label: 'THE TWO BOSS HORSES' },       // (not used at the moment)
};
const LEVEL_WAVES = [['horse', 'fire', 'mini'], ['horse', 'fire', 'mini', 'green'], ['horse', 'fire', 'mini', 'green', 'laser']];
const BOSS_HP = [2600, 5200, 9000];                   // each boss is tougher than the last (the shotgun hits hard enough for the last one)
const WAVE_SCALE = [1.5, 1.8, 2.2];                  // later bosses summon bigger waves (the boss-horse wave stays at 2 + level)
// Boss attacks, per level: each is a short warning (the boss flickers and stands still), then it lands. Dodge by moving.
// WhatsApp Horse (level 3) has his own: spam (a stream of chat bubbles), ring (bubbles every way), call (an incoming call that
// lands as a shockwave - get far away), ticks (homing blue double ticks) and charge. When he goes ONLINE (his last stage) he's faster
// and attacks twice as often.
const BOSS_ATTACKS = [['fan', 'charge'], ['fan', 'charge', 'stomp'], ['spam', 'ring', 'call', 'ticks', 'charge']];
const ATTACK_WARN = { fan: 0.7, charge: 0.9, stomp: 1.0, ring: 1.1, spam: 0.6, call: 1.4, ticks: 0.8 };
function fireball(t, a) { things.push({ kind: 'fireball', x: t.x, y: t.y, vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 6.5, size: 0.42, z: 0.3 }); }
function bubble(t, a, sp = 6.5) { things.push({ kind: 'fireball', sprite: 'bubble', x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 0.55, z: 0.9, dmg: 10 }); }
function laserBolt(t) { // a fast laser bolt, aimed a little ahead of where you're moving
  const lead = 0.18, tx = P.x + (P.vx || 0) * lead, ty = P.y + (P.vy || 0) * lead, a = Math.atan2(ty - t.y, tx - t.x);
  things.push({ kind: 'fireball', sprite: 'laser', x: t.x, y: t.y, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, size: 0.32, z: 0.55, dmg: 9 });
  sfx('laser');
}
function ticks(t, a) { things.push({ kind: 'fireball', sprite: 'ticks', home: true, life: 5, x: t.x, y: t.y, vx: Math.cos(a) * 3.2, vy: Math.sin(a) * 3.2, size: 0.5, z: 0.6, dmg: 12 }); }
let bossIntroAt = -99; const BOSS_INTRO_SECS = 4.8;   // every boss's entrance when its gate opens (freezes the game, like the token)
function finalDeath(t) { // WhatsApp Horse leaves the group: green blasts all over him, the screen shakes, then the doors open
  say('WHATSAPP HORSE HAS LEFT THE GROUP', 4); P.shake = 1.2; sfx('ding');
  for (let i = 0; i < 9; i++) setTimeout(() => {
    things.push({ kind: 'boom', x: t.x + (Math.random() - 0.5) * 3, y: t.y + (Math.random() - 0.5) * 3, age: 0, size: 0.6, z: Math.random() * 1.5 });
    sfx('boom'); P.shake = Math.max(P.shake, 0.6); P.flashBoom = 0.2;
  }, 150 + i * 220);
  setTimeout(() => say('THE DOORS ARE OPEN - GET TO THE EXIT', 3), 2400);
}
function makeChatSprites() { // the chat bubble and the blue double tick WhatsApp Horse throws, drawn here rather than loaded
  const b = document.createElement('canvas'); b.width = 64; b.height = 52; let g = b.getContext('2d');
  g.fillStyle = '#25d366'; g.beginPath(); g.roundRect(2, 2, 60, 38, 12); g.fill(); g.beginPath(); g.moveTo(10, 36); g.lineTo(4, 50); g.lineTo(22, 38); g.fill();
  g.strokeStyle = '#0b5d2a'; g.lineWidth = 3; g.beginPath(); g.roundRect(2, 2, 60, 38, 12); g.stroke();
  g.fillStyle = '#fff'; for (const x of [18, 32, 46]) { g.beginPath(); g.arc(x, 21, 4.5, 0, 7); g.fill(); }
  IMG.bubble = b;
  const l = document.createElement('canvas'); l.width = l.height = 40; g = l.getContext('2d');      // a laser bolt: a hot magenta glow with a white core
  const lg = g.createRadialGradient(20, 20, 0, 20, 20, 20); lg.addColorStop(0, '#fff'); lg.addColorStop(0.25, '#ff7af0'); lg.addColorStop(0.6, 'rgba(255,0,200,0.6)'); lg.addColorStop(1, 'rgba(255,0,200,0)');
  g.fillStyle = lg; g.fillRect(0, 0, 40, 40);
  IMG.laser = l;
  const k = document.createElement('canvas'); k.width = 64; k.height = 40; g = k.getContext('2d');
  g.strokeStyle = '#34b7f1'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
  for (const dx of [0, 16]) { g.beginPath(); g.moveTo(6 + dx, 20); g.lineTo(18 + dx, 32); g.lineTo(40 + dx, 6); g.stroke(); }
  IMG.ticks = k;
}
function bossAttack(t, dt, d) { // returns true while an attack has the boss busy (he doesn't chase or bite)
  if (t.atk) {
    const k = t.atk.kind; t.atk.t += dt; t.warn = t.atk.t < ATTACK_WARN[k];
    if (t.warn && k === 'call' && !t.atk.rang) { t.atk.rang = true; sfx('ring'); }   // the incoming call rings while he winds up
    if (t.warn) return true;
    if (!t.atk.done) {                                                              // the moment it lands
      t.atk.done = true; const a = Math.atan2(P.y - t.y, P.x - t.x);
      if (k === 'fan') for (let i = -2 - levelNo; i <= 2 + levelNo; i++) fireball(t, a + i * 0.2);
      if (k === 'ring' && !t.final) for (let i = 0; i < 20; i++) fireball(t, i * 6.283 / 20);
      if (k === 'stomp') { sfx('die'); if (d < 6 + t.sz * 0.2) damage(t.dmg * 0.6); }
      if (k === 'charge') { t.atk.vx = Math.cos(a) * 9; t.atk.vy = Math.sin(a) * 9; t.atk.hit = false; }
      if (k === 'call') { sfx('boom'); P.shake = 0.8; P.flashCall = 0.4; if (d < 9) damage(t.rage ? 30 : 25); }                // the call connects: a shockwave
      if (k === 'ticks') { for (let i = 0; i < (t.rage ? 4 : 2); i++) ticks(t, a + (i - (t.rage ? 1.5 : 0.5)) * 0.6); sfx('ding'); }
      if (k === 'ring' && t.final) { const n = t.rage ? 28 : 22; for (let i = 0; i < n; i++) bubble(t, i * 6.283 / n + a); t.atk.second = !!t.rage; }
      if (k === 'spam') t.atk.next = 0;
      if (k !== 'charge' && k !== 'call') sfx('spit', 1);
    }
    if (k === 'spam' && t.atk.t < ATTACK_WARN.spam + 1.4) {                          // message spam: a stream of bubbles at you
      t.atk.next -= dt;
      if (t.atk.next <= 0) { t.atk.next = t.rage ? 0.06 : 0.09; bubble(t, Math.atan2(P.y - t.y, P.x - t.x) + (Math.random() - 0.5) * 0.5, 6.5); if (Math.random() < 0.3) sfx('ding'); }
      return true;
    }
    if (k === 'ring' && t.atk.second && t.atk.t > ATTACK_WARN.ring + 0.35) { t.atk.second = false; for (let i = 0; i < 28; i++) bubble(t, (i + 0.5) * 6.283 / 28); } // online: a second ring
    if (k === 'charge' && t.atk.t < ATTACK_WARN.charge + 0.8) {                     // a straight, fast dash
      if (move(t, t.atk.vx * dt, t.atk.vy * dt, 0.4)) t.atk.t = 99;
      if (!t.atk.hit && d < Math.min(t.sz * 0.48, 3.6) + 0.5) { t.atk.hit = true; damage(t.dmg); sfx('neigh', 1); }
      return true;
    }
    if (k === 'charge' || t.atk.t > ATTACK_WARN[k] + 0.4) { t.atk = null; t.atkCd = (t.final ? 1.4 + Math.random() * 1.2 : 1.8 + Math.random() * 1.5) * (t.rage ? 0.5 : 1); t.warn = false; return false; }
    return true;
  }
  t.atkCd = (t.atkCd ?? 3) - dt;
  if (t.atkCd <= 0 && d > 3) { const list = BOSS_ATTACKS[levelNo]; t.atk = { kind: list[Math.floor(Math.random() * list.length)], t: 0 }; }
  return false;
}
function summonWave(boss, w) {
  const type = WAVE_TYPES[LEVEL_WAVES[levelNo][w]];
  sfx('die');
  const spot = () => {                                                              // somewhere free in the boss's line of sight
    for (let k = 0; k < 60; k++) {
      const a = Math.random() * 6.283, r = 2.5 + Math.random() * 3 + Math.max(0, boss.sz - 6), x = boss.x + Math.cos(a) * r, y = boss.y + Math.sin(a) * r;
      if (![[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([dx, dy]) => blockedBy(x + dx, y + dy)) && boss.room.has(Math.floor(x) + ',' + Math.floor(y)) && sees(boss, { x, y })) return [x, y];
    }
    return [boss.x, boss.y];
  };
  for (let i = 0; i < (type.kind === 'boss' ? levelNo : Math.round(type.n * WAVE_SCALE[levelNo])); i++) {
    const [x, y] = spot();
    if (type.kind === 'boss') things.push({ x, y, kind: 'boss', name: '', sprite: 'boss', sz: type.size, size: type.size, speed: 1.3, dmg: 25, hp: type.hp, maxhp: type.hp, minion: true, beam: BEAM_SECS, state: 'chase', pain: 0, cd: 1.5, path: null, repath: 0, vx: 0, vy: 0, anim: 0 });
    else things.push({ x, y, kind: type.kind, hp: hpOf(type.hp), size: type.size, minion: true, beam: BEAM_SECS, state: 'chase', cd: 1, pain: 0, attack: 0, anim: Math.random() * 2, vx: 0, vy: 0 });
  }
  for (let i = 0; i < Math.round((levelNo * 2 + 4) * D().ammo); i++) { const [x, y] = spot(); things.push({ x, y, kind: 'bullets', size: 0.3 }); }   // more ammo on the harder fights (less on harder difficulties)
  if (levelNo === 2) for (let i = 0; i < Math.round(6 * D().ammo); i++) { const [x, y] = spot(); things.push({ x, y, kind: 'ammo', size: 0.35 }); }  // shells only where the shotgun is
}
function bfsPath(a, b) { // shortest walkable route between two things, as a list of [x,y] cells (the boss is too big to cut corners)
  const w = map[0].length, h = map.length, sx = Math.floor(a.x), sy = Math.floor(a.y), gx = Math.floor(b.x), gy = Math.floor(b.y);
  const prev = new Int32Array(w * h).fill(-1), q = [sy * w + sx]; prev[q[0]] = q[0];
  for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % w, y = (c / w) | 0;
    if (x === gx && y === gy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, n = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || prev[n] >= 0 || blockedBy(nx + 0.5, ny + 0.5)) continue;
      prev[n] = c; q.push(n);
    }
  }
  const goal = gy * w + gx; if (prev[goal] < 0) return null;
  const path = []; for (let c = goal; c !== prev[c]; c = prev[c]) path.push([c % w, (c / w) | 0]);
  return path.concat([[sx, sy]]).reverse();
}
function bossStep(t, dt, d) { // huge: follows the shortest route and hits very hard when he reaches you
  if (t.state === 'dead') { t.size = Math.max(0.5, t.size - dt * 1.8); t.z = 0; return; } // slumps to the floor
  if (!P.gateShut) return;                                                         // asleep until you are inside and the door has slammed, so the fight can't spill out through the gate
  if (t.phase > 0) { const was = t.phase; t.phase -= dt; if (was > BEAM_AT && t.phase <= BEAM_AT) { summonWave(t, t.waves - 1); t.hidden = true; t.atk = null; t.warn = false; } return; } // stage break: frozen, then he vanishes as the wave beams in
  if (t.hidden) {                                                                  // invisible, still and harmless until every horse of the wave is dead
    if (things.some(m => m.minion && m.state !== 'dead')) return;
    t.hidden = false; t.cd = 1.5; t.atkCd = 3; sfx('neigh', 1);
    if (t.final && t.waves === t.nWaves && !t.rage) { t.rage = true; t.speed *= 1.5; t.atkCd = 1.2; P.shake = 0.8; sfx('ding'); say('WHATSAPP HORSE IS ONLINE - HE IS FURIOUS', 3); } // his last stage
    else say(t.final ? 'WHATSAPP HORSE IS BACK ONLINE' : 'THE BOSS RETURNS', 2.5);
  }
  t.pain -= dt; t.cd -= dt; t.repath -= dt; t.size = t.sz + 0.15 * Math.sin(clock() * 1.4);
  if (t.faces) {                                                                   // WhatsApp Horse gallops, Sitting Horse scoots on his bum; both face the way they move on screen
    const mx = t.x - (t.lx ?? t.x), my = t.y - (t.ly ?? t.y); t.lx = t.x; t.ly = t.y;
    const moving = Math.hypot(mx, my) > 0.0005, side = mx * P.px + my * P.py;    // + = moving right across the screen
    if (moving && Math.abs(side) > 0.0003) t.flip = t.faces === 'left' ? side > 0 : side < 0;
    const hop = t.final ? [t.rage ? 10 : 7, 0.3] : [5, 0.2];                       // [bounces per second-ish, height]
    t.z = moving && !t.atk ? Math.abs(Math.sin(clock() * hop[0])) * hop[1] : 0;
  }
  if (!t.minion && bossAttack(t, dt, d)) return;
  if (t.repath <= 0) { t.path = bfsPath(t, P); t.repath = 0.4; }
  const next = t.path && t.path.length > 1 ? t.path[1] : null, tx = next ? next[0] + 0.5 : P.x, ty = next ? next[1] + 0.5 : P.y;
  const dx = tx - t.x, dy = ty - t.y, dd = Math.hypot(dx, dy) || 1;
  const reach = Math.min(t.sz * 0.48, 3.6);                                         // reach stops growing with size: the face is huge, his bite is not
  if (d > reach) move(t, dx / dd * t.speed * dt, dy / dd * t.speed * dt, 0.4);
  if (d < reach + 0.4 && t.cd <= 0) { t.cd = 1.4; damage(t.dmg); sfx('neigh', 1); }
}
// big: damage a shot does to a horse (horses take one hit per shot; the boss takes dmg per pellet). The pistol is the starting gun: fast and accurate, one hard bullet. The shotgun unlocks at level 3: seven pellets, slow reload.
// The pistol is slower now; the shotgun is the real upgrade: one blast kills any small horse and shoves it back, and it hits
// a boss for about 150 a shot (the pistol does about 60).
const WEAPONS = { pistol: { pellets: 1, spread: 0.015, cd: 0.65, dmg: 55, spread2: 10, big: 1, ammo: 'bullets' }, shotgun: { pellets: 7, spread: 0.12, cd: 0.7, dmg: 18, spread2: 8, big: 3, knock: 0.8, ammo: 'ammo' } };
// The punch (E, or click with no ammo): no ammo, short reach, can't be dodged by the blue horses, shoves the horse away.
const PUNCH = { cd: 0.5, reach: 1.4, hits: 2, boss: 90, knock: 1.6 };
// The Q jump: a quick hop about 3.5 squares straight back (away from where you look), and nothing can hit you while it lasts.
// Made for dodging boss attacks; works anywhere. 10 second cooldown (shown in the view's bottom-left corner, ui.js).
const DASH = { speed: 14, secs: 0.25, cd: 10 };
function jumpBack() {
  if (mode !== 'play') return;
  if ((P.dashCd || 0) > 0) { say(`JUMP READY IN ${Math.ceil(P.dashCd)}`, 0.8); return; }
  P.dashCd = DASH.cd; P.dashT = DASH.secs; P.dashDx = P.dx; P.dashDy = P.dy;
  P.safe = Math.max(P.safe, DASH.secs + 0.2); P.shake = Math.max(P.shake || 0, 0.3); sfx('jump');
}
function knockback(t, dist) { // shoved straight away from you, in small steps so it can't pass through a wall
  const ex = t.x - P.x, ey = t.y - P.y, d = Math.hypot(ex, ey) || 1;
  for (let i = 0; i < 4; i++) move(t, ex / d * dist / 4, ey / d * dist / 4, 0.3);
  t.pain = Math.max(t.pain || 0, 0.35);
}
function punch() {
  if (mode !== 'play' || (P.punchCd || 0) > 0) return;
  P.punchCd = PUNCH.cd; P.punchAt = clock(); sfx('punch');
  let best = null, bd = PUNCH.reach;                                              // the nearest horse roughly in front of you
  for (const t of things) {
    if (!isEnemy(t) || t.state === 'dead' || t.hp <= 0 || t.phase > 0 || t.beam > 0 || t.hidden) continue;
    const ex = t.x - P.x, ey = t.y - P.y, dist = Math.hypot(ex, ey) || 1, d = dist - (t.kind === 'boss' ? Math.min(t.sz * 0.3, 2.5) : 0);
    if (d > bd || (ex * P.dx + ey * P.dy) / dist < 0.6) continue;
    best = t; bd = d;
  }
  if (!best) return;
  hurtHorse(best, best.kind === 'boss' ? PUNCH.boss : PUNCH.hits); P.shake = Math.max(P.shake || 0, 0.25); sfx('hurt', 0.6);
  if (best.kind !== 'boss' && best.state !== 'dead') knockback(best, PUNCH.knock);
}
const AMMO = { ammo: { max: 50, give: 5 }, bullets: { max: 100, give: 15 } };   // shells are scarce, bullets plentiful
function shoot() {
  if (P.cd > 0) return;
  const gun = WEAPONS[P.weapon];
  if (P[gun.ammo] <= 0) { punch(); return; }                                    // out of ammo: you punch instead
  P[gun.ammo]--; P.cd = P.weapon === 'pistol' ? D().pistolCd : gun.cd; P.flash = 0.12; sfx('shot'); if (P.weapon === 'shotgun') P.shake = Math.max(P.shake || 0, 0.18); // the shotgun kicks
  for (const t of things) if (isHorse(t) && t.state === 'idle' && Math.hypot(t.x - P.x, t.y - P.y) < 12) t.state = 'chase';
  const a0 = Math.atan2(P.dy, P.dx), dodged = new Map(), onceHit = new Set(); // dodged: mini horse -> did it jump this shot
  for (let i = 0; i < gun.pellets; i++) {
    const a = a0 + (Math.random() - 0.5) * gun.spread, rx = Math.cos(a), ry = Math.sin(a);
    let best = null, bd = castRay(P.x, P.y, rx, ry, 0.75).dist;
    for (const t of things) {
      if (!isEnemy(t) || t.hp <= 0 || t.state === 'dead' || t.phase > 0 || t.beam > 0 || t.hidden) continue;
      const ex = t.x - P.x, ey = t.y - P.y, along = ex * rx + ey * ry;
      if (along > 0 && along < bd && Math.abs(ex * ry - ey * rx) < (t.kind === 'boss' ? t.hitR || t.sz * 0.35 : t.kind === 'greenhorse' ? 0.6 : t.kind === 'minihorse' ? 0.25 : 0.35)) { best = t; bd = along; }
    }
    if (best && best.kind === 'minihorse') {
      if (!dodged.has(best)) { const jumps = Math.random() < D().dodge; dodged.set(best, jumps); if (jumps) { best.jump = 0.45; sfx('pickup'); } }
      if (dodged.get(best)) continue;                                              // it jumped: this shot does nothing to it
    }
    if (best && best.kind !== 'boss') {                                            // horses: one hit per shot however many pellets land
      if (!onceHit.has(best)) { onceHit.add(best); hurtHorse(best, gun.big); if (gun.knock && best.state !== 'dead') knockback(best, gun.knock); }
      continue;
    }
    if (best) hurtHorse(best, gun.dmg + Math.random() * gun.spread2);
  }
}
function rotate(a) {
  const c = Math.cos(a), s = Math.sin(a);
  [P.dx, P.dy] = [P.dx * c - P.dy * s, P.dx * s + P.dy * c];
  [P.px, P.py] = [P.px * c - P.py * s, P.px * s + P.py * c];
}

const keys = {}; let mouseDX = 0;
function update(dt) {
  rotate(((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * 2.6 * dt + mouseDX * 0.0025); mouseDX = 0;
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const str = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let mx = P.dx * fwd - P.dy * str, my = P.dy * fwd + P.dx * str;
  const len = Math.hypot(mx, my);
  const run = 3.2 * (P.boost > 0 ? BOOST.speed : 1);                               // a Celsius makes you faster
  P.vx = len ? mx / len * run : 0; P.vy = len ? my / len * run : 0;                // your velocity (laser horses aim ahead of you)
  if (P.dashT > 0) {                                                               // the Q jump: a quick hop straight backwards, untouchable
    const step = Math.min(dt, P.dashT); P.dashT -= step;
    move(P, -P.dashDx * DASH.speed * step, -P.dashDy * DASH.speed * step, 0.25);
  }
  if (len) {
    mx *= run * dt / len; my *= run * dt / len; P.bob += dt * 10;
    const bump = move(P, mx, my, 0.25);
    if (bump === 'X') {
      if (!P.bossDead) say(P.gotToken ? 'THE DOOR IS LOCKED - KILL THE BOSS' : 'THE DOOR IS LOCKED - KILL EVERY HORSE', 2);
      else if (levelNo + 1 < LEVELS.length) { mode = 'map'; mapAt = clock(); keys.mouse = false; document.exitPointerLock?.(); } // the between-levels map (ui.js); click the next place to go on
      else { mode = 'win'; RUN.time = clock() - RUN.start; winAt = clock(); keys.mouse = false; document.exitPointerLock?.(); } // the epic win screen (ui.js)
    } else if (bump === 'G') {
      if (P.gateShut) say('THE DOOR IS SHUT - KILL THE BOSS', 2); else if (P.gotToken) openGate(); else say('THE BOSS GATE NEEDS AN EVIL TOKEN - KILL EVERY HORSE', 2);
    }
  }
  if (P.gateOpen && !P.gateShut && !P.bossDead) {                                 // step inside the boss area and the door slams shut behind you
    const b = things.find(t => t.kind === 'boss' && !t.minion);
    if (b && b.room.has(Math.floor(P.x) + ',' + Math.floor(P.y))) { P.gateShut = true; setGate('G'); checkpoint(); sfx('die');
      P.shake = 0.6; say('THE DOOR SLAMS SHUT - NO ESCAPE', 3); if (b.final) [0, 0.25].forEach(s => setTimeout(() => sfx('ding'), s * 1000)); }
  }
  if (keys.Space || keys.mouse) shoot();
  if (keys.KeyF) { keys.KeyF = false; throwBottle(); }
  if (keys.KeyE) { keys.KeyE = false; punch(); }
  if (keys.KeyQ) { keys.KeyQ = false; jumpBack(); }
  if (keys.KeyC) { keys.KeyC = false; drinkCelsius(); }
  P.safe -= dt; P.cd -= dt; P.flash -= dt; P.throwCd -= dt; P.punchCd = (P.punchCd || 0) - dt; P.dashCd = (P.dashCd || 0) - dt; P.boost = (P.boost || 0) - dt; P.flashBoom -= dt; P.hurt = Math.max(0, P.hurt - dt); P.glow = Math.max(0, P.glow - dt);

  for (const t of things) {
    if (t.gone || t.kind === 'prop') continue;
    const ex = P.x - t.x, ey = P.y - t.y, d = Math.hypot(ex, ey);
    if (t.kind === 'fireball') {                                                    // fire horses' bottles, and WhatsApp Horse's bubbles and ticks
      if (t.home) {                                                                 // blue ticks turn towards you, slowly, then fizzle out
        t.life -= dt; if (t.life <= 0) { t.gone = true; continue; }
        const sp = Math.hypot(t.vx, t.vy), want = Math.atan2(ey, ex), have = Math.atan2(t.vy, t.vx);
        let turn = want - have; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); const a = have + Math.max(-1.6 * dt, Math.min(1.6 * dt, turn));
        t.vx = Math.cos(a) * sp; t.vy = Math.sin(a) * sp;
      }
      if (move(t, t.vx * dt, t.vy * dt, 0.05)) t.gone = true;
      else if (d < 0.45) { t.gone = true; damage(t.dmg || 10); }
      continue;
    }
    if (t.kind === 'bottle') {                                                    // a Fireball bottle on the ground
      if (d < 0.7 && P.bottles < BOTTLES_MAX) { t.gone = true; P.bottles++; P.glow = 0.3; sfx('pickup'); if (!P.toldBottle) { P.toldBottle = true; say('FIREBALL WHISKEY - F OR RIGHT CLICK TO THROW', 3); } }
      continue;
    }
    if (t.kind === 'thrown') {                                                    // in the air: an arc, then it smashes on whatever it meets
      t.age += dt; t.z = 0.4 + 2.2 * t.age - 3.2 * t.age * t.age;
      const wall = move(t, t.vx * dt, t.vy * dt, 0.1), hit = things.some(m => isEnemy(m) && m.state !== 'dead' && !m.hidden && !(m.beam > 0) && Math.hypot(m.x - t.x, m.y - t.y) < (m.kind === 'boss' ? Math.min(m.sz * 0.4, 3) : 0.6));
      if (wall || hit || t.age > 0.95) { t.gone = true; explode(t.x, t.y); }
      continue;
    }
    if (t.kind === 'boom') { t.age += dt; t.size = 0.6 + t.age * 6; if (t.age > 0.45) t.gone = true; continue; }
    if (t.kind === 'celsius') {                                                   // one can at a time
      if (d < 0.7 && !P.celsius) { t.gone = true; P.celsius = true; P.glow = 0.3; sfx('pickup'); say('CELSIUS - PRESS C TO DRINK IT', 2.5); }
      else if (d < 0.7 && clock() - (P.fullAt || 0) > 3) { P.fullAt = clock(); say('YOU CAN ONLY CARRY ONE CELSIUS', 2); }
      continue;
    }
    if (t.kind === 'ibiza') {
      if (d < 0.8 && !P.totem) { t.gone = true; P.totem = true; P.glow = 0.3; sfx('ibiza'); say('YOU GOT THE SEAT IBIZA - TOTEM OF UNDYING', 3); }
      continue;
    }
    if (t.kind === 'health' || t.kind === 'ammo' || t.kind === 'bullets') {
      if (d < 0.6 && (t.kind === 'health' ? P.hp < 100 : P[t.kind] < AMMO[t.kind].max)) {
        t.gone = true; P.glow = 0.3; sfx('pickup');
        if (t.kind === 'health') P.hp = Math.min(100, P.hp + 30); else P[t.kind] = Math.min(AMMO[t.kind].max, P[t.kind] + AMMO[t.kind].give);
      }
      continue;
    }
    if (t.beam > 0) { t.beam -= dt; continue; }                                     // still beaming down: can't move or bite
    if (t.kind === 'boss') { bossStep(t, dt, d); continue; }
    if (t.state === 'dead') continue;
    t.cd -= dt; t.pain -= dt; t.attack -= dt;
    if (t.jump > 0) { t.jump -= dt; t.z = t.jump > 0 ? 0.55 * Math.sin(Math.PI * (1 - t.jump / 0.45)) : 0; } // the dodge hop
    if (t.state === 'idle') {
      if (d < 14 && sees(t, P)) { t.state = 'chase'; sfx('neigh', Math.max(0.2, 1 - d / 14)); }
      continue;
    }
    if (t.pain > 0) continue;
    const fire = t.kind === 'firehorse', mini = t.kind === 'minihorse', green = t.kind === 'greenhorse', laser = t.kind === 'laserhorse';
    if (laser) {                                                                    // laser horse: stands off, charges (flickering), then fires three bolts
      t.warn = t.charge > 0;
      if (t.charge > 0) { t.charge -= dt; if (t.charge <= 0) { t.burst = 3; t.burstCd = 0; } }
      else if (t.burst > 0) { t.burstCd -= dt; if (t.burstCd <= 0) { t.burst--; t.burstCd = 0.13; laserBolt(t); if (t.burst === 0) t.cd = 2.2 + Math.random(); } }
      else if (d < 14 && t.cd <= 0 && sees(t, P)) { t.charge = 0.6; t.attack = 0.6; sfx('charge'); }
    }
    if (!fire && !laser && d < (mini ? 0.6 : green ? 1.3 : 0.9)) { // bite/kick
      t.vx = t.vy = 0;
      if (t.cd <= 0) { t.cd = mini ? 0.7 : green ? 1.1 : 1; t.attack = 0.35; damage(mini ? 3 + Math.random() * 3 : green ? 10 + Math.random() * 6 : 5 + Math.random() * 5); }
      continue;
    }
    if (fire && d < 9 && t.cd <= 0 && sees(t, P)) {
      t.cd = 2.2 + Math.random(); t.attack = 0.4; sfx('spit', 0.6);
      things.push({ kind: 'fireball', x: t.x, y: t.y, vx: ex / d * 5, vy: ey / d * 5, size: 0.42, z: 0.3 }); // size = drawn height only (the bottle is bigger than the old fireball)
    }
    if (d > (fire ? 3 : laser ? 4.5 : mini ? 0.55 : green ? 1.2 : 0.8) && !(laser && (t.charge > 0 || t.burst > 0))) { // laser horses stand still to shoot
      const sp = Math.max(D().minSpeed, mini ? D().mini : (fire || laser ? 1.6 : green ? 2.2 : 2.6) * D().speed); // you run at 3.2: on hard the blue ones are quicker (punch them), on extreme every horse is
      t.vx = ex / d * sp; t.vy = ey / d * sp; t.anim += dt * (fire ? 6 : 9);
      move(t, t.vx * dt, t.vy * dt, mini ? 0.2 : green ? 0.45 : 0.3);
    }
  }
  if (things.some(t => t.gone)) things = things.filter(t => !t.gone);             // spent fireballs, blasts and picked-up items
}

// ---------- rendering ----------
// Floor layer: each level's floorMap picks a texture per cell ('.' = the level's floor). A texture can be path|lineX (dashed road line
// along x), lineY, zebraX or zebraY (crossing stripes). Pixels come from 64x64 arrays so any cell can have its own texture.
let FLOOR = null, floorImg, floorBuf;
const floorTex = {};                                 // spec -> Uint32Array(64*64)
function floorPixels(spec) {
  if (floorTex[spec]) return floorTex[spec];
  const [path, deco] = spec.split('|'), c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.drawImage(IMG[path], 0, 0, 64, 64);
  if (deco === 'lineX' || deco === 'lineY') { g.fillStyle = '#e8c020'; for (let i = 0; i < 64; i += 32) deco === 'lineX' ? g.fillRect(i, 30, 20, 4) : g.fillRect(30, i, 4, 20); }
  if (deco === 'zebraX' || deco === 'zebraY') { g.fillStyle = 'rgba(235,235,225,0.9)'; for (let i = 4; i < 64; i += 16) deco === 'zebraX' ? g.fillRect(0, i, 64, 8) : g.fillRect(i, 0, 8, 64); }
  return floorTex[spec] = new Uint32Array(g.getImageData(0, 0, 64, 64).data.buffer);
}
function buildFloor(lamps) {
  const l = LEVELS[levelNo], w = map[0].length, h = map.length, chars = { '.': 0 }, tex = [floorPixels(l.floor || 'assets/textures/ground/burned_ground_01.jpg')];
  for (const [c, spec] of Object.entries(l.floors || {})) { chars[c] = tex.length; tex.push(floorPixels(spec)); }
  const grid = new Uint8Array(w * h), light = new Float32Array(w * h);
  (l.floorMap || []).forEach((row, y) => [...row].forEach((c, x) => { grid[y * w + x] = chars[c] || 0; }));
  for (const t of lamps) for (let y = Math.max(0, Math.floor(t.y - 4)); y < Math.min(h, t.y + 4); y++) for (let x = Math.max(0, Math.floor(t.x - 4)); x < Math.min(w, t.x + 4); x++)
    light[y * w + x] = Math.min(1, light[y * w + x] + Math.max(0, 1 - Math.hypot(x + 0.5 - t.x, y + 0.5 - t.y) / 4));
  FLOOR = { w, h, grid, tex, light };
}
// Returns [image, sx, sy, sw, sh]. Horses: pick the animation from their state, and the angle row from
// where the player stands relative to the way the horse faces. The r* fields are drawing bookkeeping only.
function spriteFor(t, now) {
  if (!isHorse(t)) {
    const img = IMG[t.sprite || t.kind];
    if (t.kind === 'fireball' && t.sprite) return [IMG[t.sprite], 0, 0, IMG[t.sprite].width, IMG[t.sprite].height, false]; // chat bubbles, blue ticks
    if (t.faces) return [img, 0, 0, img.width, img.height, !!t.flip];                                                     // boss photos face where they're going
    if (t.kind === 'fireball' || t.kind === 'thrown') return [IMG.fireball, (Math.floor(now * 14) % 8) * 48, 0, 48, 48, false]; // a Fireball bottle, tumbling
    if (t.kind === 'bottle') return [IMG.fireball, 0, 0, 48, 48, false];                                                     // one lying on the ground
    if (t.kind === 'boom') return [IMG.fire, 0, 0, IMG.fire.width, IMG.fire.height, Math.floor(now * 20) % 2 === 0];           // the blast, flickering
    return [img, 0, 0, img.width, img.height, false];
  }
  const sheet = SPRITE_SHEETS[t.kind];
  const moved = t.rx !== undefined && (t.x !== t.rx || t.y !== t.ry);
  t.rx = t.x; t.ry = t.y;
  if (moved) t.face = Math.atan2(t.vy, t.vx);
  else if (t.state === 'chase') t.face = Math.atan2(P.y - t.y, P.x - t.x);
  if (t.face === undefined) t.face = t.anim * Math.PI; // sleeping horses face a random way
  const since = (key, on) => { if (on && !t[key + 'On']) t[key + 'At'] = now; t[key + 'On'] = on; return now - t[key + 'At']; };
  const dead = t.state === 'dead', hurt = since('rpain', t.pain > 0), kick = since('rattack', t.attack > 0), died = since('rdead', dead);
  const name = dead ? 'death' : t.pain > 0 ? 'pain' : t.attack > 0 ? 'attack' : moved ? (t.kind === 'firehorse' ? 'walk' : 'run') : 'idle';
  const a = sheet.animations[name];
  const clock = { death: died, pain: hurt, attack: kick }[name] ?? now + t.anim; // t.anim: random per-horse phase
  const frame = a.loop ? Math.floor(clock * a.fps) % a.frames : Math.min(a.frames - 1, Math.floor(clock * a.fps));
  const rel = Math.atan2(P.y - t.y, P.x - t.x) - t.face;
  const angle = ((Math.round(-rel / (Math.PI / 4)) % 8) + 8) % 8;
  const fw = sheet.frameWidth, fh = sheet.frameHeight;
  const row = a.row + (sheet.angles > 1 ? angle : 0); // one-angle sheets store a single side view
  return [IMG['sheet_' + t.kind], frame * fw, row * fh, fw, fh, sheet.mirror?.includes(angle)];
}
function text(s, x, y, size, color, align = 'center', font = 'Impact, "Arial Black", sans-serif') {
  ctx.font = `${size}px ${font}`; ctx.textAlign = align;
  ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1); ctx.fillStyle = color; ctx.fillText(s, x, y);
}

function drawSky(h) {
  if (P.heaven) {                                    // after GABE: a clear blue sky for the rest of the level
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2f7fe0'); g.addColorStop(1, '#bfe4ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, h); return;
  }
  const sky = IMG.sky, fov = 2 * Math.atan(PLANE), sw = sky.width * fov / (2 * Math.PI);
  let sx = ((Math.atan2(P.dy, P.dx) - fov / 2) / (2 * Math.PI) * sky.width) % sky.width; if (sx < 0) sx += sky.width;
  const top = sky.height * 0.2, sh = sky.height * 0.5 - top, first = Math.min(sw, sky.width - sx);
  ctx.drawImage(sky, sx, top, first, sh, 0, 0, W * first / sw, h);
  if (first < sw) ctx.drawImage(sky, 0, top, sw - first, sh, W * first / sw, 0, W * (sw - first) / sw, h);
}

let shotAt = -99, flashOn = false;
function render(now) {
  ctx = viewCtx; ctx.imageSmoothingEnabled = false;
  drawSky(HALF);

  // floor: cast per pixel through the floor layer, fogged red, warm where a streetlight shines
  const F = FLOOR, sx = 2 * P.px / W, sy = 2 * P.py / W;
  for (let y = HALF + 1, o = 0; y < VH; y++) {
    const rd = HALF / (y - HALF), fog = Math.min(0.85, rd / 14), dx = sx * rd, dy = sy * rd;
    let fx = P.x + rd * (P.dx - P.px), fy = P.y + rd * (P.dy - P.py);
    for (let x = 0; x < W; x++, o++, fx += dx, fy += dy) {
      const cx = Math.floor(fx), cy = Math.floor(fy), ci = cx >= 0 && cy >= 0 && cx < F.w && cy < F.h ? cy * F.w + cx : -1;
      const c = F.tex[ci < 0 ? 0 : F.grid[ci]][(((fy - cy) * 64) | 0) * 64 + (((fx - cx) * 64) | 0)], L = ci < 0 ? 0 : F.light[ci], f = fog * (1 - 0.8 * L), k = 1 - f;
      const r = Math.min(255, (c & 255) * k + 25 * f + L * 55), g = Math.min(255, ((c >> 8) & 255) * k + L * 38), b = Math.min(255, ((c >> 16) & 255) * k + L * 10);
      floorBuf[o] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
  }
  ctx.putImageData(floorImg, 0, HALF + 1);

  // walls
  const LV = LEVELS[levelNo], maxMul = LV.maxMul ??= Math.max(1, ...Object.values(LV.heights || {}));
  for (let x = 0; x < W; x++) {
    const cam = 2 * x / W - 1, rx = P.dx + P.px * cam, ry = P.dy + P.py * cam;
    // keep looking past a wall while something behind it could still show above it; draw far to near
    const topOf = h => HALF + VH / h.dist * (0.5 - wallH(h.cell)), hits = [];
    let minTop = VH;                                                               // only walls that rise above everything in front of them get drawn
    for (const h of castRays(P.x, P.y, rx, ry, (h, n) => n < 16 && wallH(h.cell) < maxMul && topOf(h) > 0
      && h.mx > 0 && h.my > 0 && h.mx < map[0].length - 1 && h.my < map.length - 1))   // nothing to see past the map's edge
      if (hits.length < HITS && topOf(h) < minTop) { hits.push(h); minTop = topOf(h); }
    zbuf[x] = hits[0].dist; hitN[x] = hits.length;
    for (let i = hits.length - 1; i >= 0; i--) {
    const hit = hits[i], tex = IMG[LV.walls?.[hit.cell] || SOLID[hit.cell]];
    const lh = VH / hit.dist, mul = wallH(hit.cell), top = HALF + lh / 2 - lh * mul;   // walls stand on the floor line and can be taller (skyscrapers) or shorter (fences) than 1
    hitD[x * HITS + i] = hit.dist; hitTop[x * HITS + i] = top;
    const k = LEVELS[levelNo].tile?.[hit.cell] || 1, along = hit.side === 0 ? hit.my : hit.mx;   // k: the texture spans k cells across and k up
    let u = ((along % k) + hit.wallX) / k;
    if ((hit.side === 0 && rx > 0) || (hit.side === 1 && ry < 0)) u = 1 - u;
    const tx = Math.min(tex.width - 1, Math.floor(u * tex.width));
    for (let left = mul / k, yb = HALF + lh / 2; left > 0.001; left -= 1) {                    // a tall wall repeats its texture upwards, a short one shows the bottom of it
      const part = Math.min(1, left); ctx.drawImage(tex, tx, tex.height * (1 - part), 1, tex.height * part, x, yb - lh * k * part, 1, lh * k * part); yb -= lh * k * part;
    }
    ctx.fillStyle = `rgba(25,0,0,${Math.min(0.85, hit.dist / 14 + hit.side * 0.15)})`; ctx.fillRect(x, top, 1, lh * mul);   // lighter fog so the textures read
    }
  }

  // sprites, far to near, clipped per column against the wall depth
  const inv = 1 / (P.px * P.dy - P.dx * P.py);
  const vis = things.filter(t => !t.gone && !t.hidden).map(t => {
    const rx = t.x - P.x, ry = t.y - P.y;
    return { t, tx: inv * (P.dy * rx - P.dx * ry), ty: inv * (-P.py * rx + P.px * ry) };
  }).filter(s => s.ty > 0.1).sort((a, b) => b.ty - a.ty);
  for (const { t, tx, ty } of vis) {
    const [img, sx, sy, sw, sh, flip] = spriteFor(t, now), h = t.size * VH / ty, w = h * sw / sh;
    const top = HALF + HALF / ty - h - (t.z || 0) * VH / ty, left = (W / 2) * (1 + tx / ty) - w / 2;
    if (t.phase > 0 && Math.floor(now * 12) % 2) ctx.globalAlpha = 0.25;            // a boss between stages flashes
    else if (t.warn && Math.floor(now * 16) % 2) ctx.globalAlpha = 0.55;            // an attack is winding up
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + w); x++) {
      const col = Math.floor((x - left) * sw / w);
      let clip = VH;                                                               // a nearer low wall hides only the part of the sprite below its top
      for (let i = 0; i < hitN[x]; i++) if (hitD[x * HITS + i] < ty) clip = Math.min(clip, hitTop[x * HITS + i]);
      const vh = Math.min(h, clip - top);
      if (vh > 0) ctx.drawImage(img, sx + (flip ? sw - 1 - col : col), sy, 1, sh * vh / h, x, top, 1, vh);
    }
    ctx.globalAlpha = 1;
    if (t.beam > 0) {                                                               // the bright white beam a wave horse arrives in
      const bw = Math.max(w, 0.9 * VH / ty), bl = (W / 2) * (1 + tx / ty) - bw / 2;
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, t.beam * 1.4)})`;
      for (let x = Math.max(0, Math.floor(bl)); x < Math.min(W, bl + bw); x++) if (ty < zbuf[x]) ctx.fillRect(x, 0, 1, top + h);
    }
  }

  // gun (the crosshair is drawn by ui.js, over the view)
  const moving = keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || keys.ArrowUp || keys.ArrowDown;
  const bx = moving ? Math.sin(P.bob) * 6 : 0, by = moving ? Math.abs(Math.cos(P.bob)) * 5 : 0, recoil = P.flash > 0 ? 6 : 0;
  if (P.flash > 0 && !flashOn) shotAt = now; flashOn = P.flash > 0;
  const gun = SPRITE_SHEETS[P.weapon], ga = gun.animations, since = now - shotAt;
  const fireLen = ga.fire.frames.length / ga.fire.fps;
  const gf = since < fireLen ? ga.fire.frames[Math.floor(since * ga.fire.fps)]
    : P.weapon === 'shotgun' && since > 0.3 && since < 0.62 ? ga.reload.frames[0] : ga.idle.frames[0]; // pump during the shot cooldown
  const gw = 256, gh = gw * gun.frameHeight / gun.frameWidth;
  const ps = SPRITE_SHEETS.punch, pa = ps.animations.fire, pt = clock() - (P.punchAt ?? -99), plen = pa.frames.length / pa.fps;
  if (pt >= 0 && pt < plen) ctx.drawImage(IMG.sheet_punch, pa.frames[Math.floor(pt * pa.fps)] * ps.frameWidth, 0, ps.frameWidth, ps.frameHeight, W / 2 - gw / 2 + bx, VH - gh + 4 + by, gw, gh); // the punch, in place of the gun
  else ctx.drawImage(IMG['sheet_' + P.weapon], gf * gun.frameWidth, 0, gun.frameWidth, gun.frameHeight, W / 2 - gw / 2 + bx, VH - gh + 4 + by + recoil, gw, gh);

  if (P.hurt > 0) { ctx.fillStyle = `rgba(255,0,0,${P.hurt * 0.6})`; ctx.fillRect(0, 0, W, VH); }
  if (P.glow > 0) { ctx.fillStyle = `rgba(255,255,0,${P.glow * 0.5})`; ctx.fillRect(0, 0, W, VH); }
  if (P.flashBoom > 0) { ctx.fillStyle = `rgba(255,110,0,${P.flashBoom * 1.2})`; ctx.fillRect(0, 0, W, VH); } // a bottle went off
  text(`HORSES ${P.kills}/${P.total}`, 4, 12, 9, '#ff4', 'left', '"Comic Sans MS", "Comic Sans", cursive');

  ctx = screenCtx; drawScreen(now); // bark frame, bars, slots around the view (ui.js)
}

function overlay(title, lines, color, gif) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(VX, VY, W, VH);
  if (!gif) text(title, VX + W / 2, 70, 28, color); // the title screen shows the animated gif (#bigtitle) instead of text
  lines.forEach((l, i) => text(l, VX + W / 2, (gif ? 112 : 98) + i * 13, 9, '#fff', 'center', '"Comic Sans MS", "Comic Sans", cursive'));
}

function titleScreen() { // the title fills the whole screen: no HUD frame until a level starts
  ctx = viewCtx; ctx.imageSmoothingEnabled = false; drawSky(VH);
  ctx = screenCtx; ctx.imageSmoothingEnabled = false; ctx.drawImage(view, 0, 0, SW, SH); ctx.imageSmoothingEnabled = true; // the evil sky, stretched chunky
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, SW, SH);
  difficultyPicker();
  ['the horses have gone wrong.', 'WASD move, mouse / arrows turn', 'click or space shoot, E punch', 'Q jump back, F throw, C drink a Celsius', 'walk into the EXIT wall to escape', 'CLICK TO START']
    .forEach((l, i) => text(l, SW / 2, 137 + i * 11, 9, '#fff', 'center', '"Comic Sans MS", "Comic Sans", cursive'));
  disclaimer();
}
const DIFF_BUTTONS = [{ name: 'easy', x: 108 }, { name: 'hard', x: 160 }, { name: 'extreme', x: 212 }], DIFF_Y = 113;
const DIFF_HINT = { easy: 'faster pistol, slower horses - the blue ones too', hard: 'the real game: blue horses outrun you, ammo is tight', extreme: 'everything outruns you, tougher horses, little ammo or oil, blue ones dodge' };
function difficultyPicker() { // three buttons under the logo; click one (or use left/right) to pick, click anywhere else to start
  const f = '"Comic Sans MS", "Comic Sans", cursive';
  for (const b of DIFF_BUTTONS) {
    const on = DIFF === b.name;
    ctx.fillStyle = on ? (b.name === 'extreme' ? '#8a0000' : b.name === 'easy' ? '#1d6a1d' : '#b04a00') : 'rgba(0,0,0,0.6)'; ctx.fillRect(b.x - 23, DIFF_Y - 7, 46, 13);
    ctx.strokeStyle = on ? '#ffe14a' : '#666'; ctx.lineWidth = on ? 1.2 : 0.6; ctx.strokeRect(b.x - 23, DIFF_Y - 7, 46, 13);
    text(DIFFS[b.name].label, b.x, DIFF_Y + 3, 8, on ? '#fff' : '#999', 'center', 'Impact, "Arial Black", sans-serif');
  }
  text(DIFF_HINT[DIFF], SW / 2, DIFF_Y + 15, 6.5, '#ffb070', 'center', f);
}
function difficultyClick(e) { // true if a difficulty button was clicked on the title screen
  const pt = toLogical(e), b = DIFF_BUTTONS.find(b => Math.abs(pt.x - b.x) < 24 && Math.abs(pt.y - (DIFF_Y - 0.5)) < 8);
  if (!b) return false;
  setDifficulty(b.name); sfx('pickup'); return true;
}
addEventListener('keydown', e => {
  if (mode !== 'title' || window.introOn || (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight')) return;
  const i = DIFF_ORDER.indexOf(DIFF) + (e.code === 'ArrowRight' ? 1 : -1); setDifficulty(DIFF_ORDER[(i + 3) % 3]);
});
function disclaimer() { // bottom right of the title screen, circled in red marker with an arrow pointing at it, MS Paint style
  const cx = 280, cy = 176, f = '"Comic Sans MS", "Comic Sans", cursive';
  ['DISCLAIMER:', "I don't actually", 'endorse the IDF.', 'Everything in this', 'game is satire.'].forEach((l, i) => text(l, cx, cy - 13 + i * 7, i ? 6 : 6.5, i ? '#fff' : '#ff3a2a', 'center', f));
  ctx.strokeStyle = '#e00000'; ctx.lineWidth = 2.2; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.ellipse(cx, cy - 3, 37, 23, -0.05, 0.2, Math.PI * 2 + 0.45); ctx.stroke();                   // the circle, overshooting where it starts
  ctx.beginPath(); ctx.moveTo(306, 106); ctx.quadraticCurveTo(312, 132, 293, 149); ctx.stroke();                      // the arrow, down from the clear space above
  ctx.beginPath(); ctx.moveTo(293, 140); ctx.lineTo(292, 150); ctx.lineTo(302, 149); ctx.stroke();
}

// ---------- loop + input ----------
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  const gunning = clock() - gunAt < GUN_SECS;
  if (!gunning && gunAt > 0) { gunAt = -99; P.weapon = 'shotgun'; }       // the shotgun lands in your hands
  if (mode === 'play' && clock() - tokenAt > TOKEN_SECS && !gunning && clock() - bossIntroAt > BOSS_INTRO_SECS) update(dt); // the Evil Token and the final boss's title card freeze everything
  if (P) { P.shake = Math.max(0, (P.shake || 0) - dt); P.flashCall = Math.max(0, (P.flashCall || 0) - dt); }   // screen shake (ui.js) and the call's green flash
  if (mode === 'title') titleScreen();
  else if (mode === 'win') winScreen(screenCtx, now / 1000);                 // full screen, no HUD (ui.js)
  else render(now / 1000);
  bigtitle.style.display = mode === 'title' && !window.introOn ? 'block' : 'none'; // intro.js drops its own copy in first
  logo.style.display = mode === 'title' || mode === 'win' || clock() - bossIntroAt < BOSS_INTRO_SECS ? 'none' : ''; // the corner logo belongs to the HUD
  if (mode === 'paused') overlay('PAUSED', ['click to carry on'], '#fd3');
  if (mode === 'dead') overlay('TRAMPLED', [`you got ${P.kills} of ${P.total} horses`, ...(canSudo() ? ['R - SUDO SAVE: back to the boss (one use)', 'click to restart the level'] : ['click to try again'])], '#f22');
  if (mode === 'map') drawMapScreen(screenCtx, now / 1000);                  // ui.js
  Music.want(song());                                                        // music.js crossfades when this changes
  requestAnimationFrame(frame);
}

function song() { // the track for what's happening now; undefined leaves the intro's track playing on the title screen
  if (mode === 'title') return undefined;
  if (mode === 'map') return 'map';
  if (mode === 'gabe') return 'heaven';
  if (mode === 'win') return 'intro';
  if (mode === 'dead') return null;
  const boss = P.gateOpen && !P.bossDead && things.some(t => t.kind === 'boss' && !t.minion && t.state !== 'dead');
  if (boss && levelNo === 2) return things.some(t => t.final && t.rage) ? 'finalrage' : 'final';   // WhatsApp Horse has his own track
  return boss ? 'boss' + levelNo : ['farm', 'forest', 'city'][levelNo] || 'farm';
}

cv.addEventListener('mousedown', e => {
  initAudio();
  if (mode === 'play') {
    if (!document.pointerLockElement) try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {} // the lock was refused or lost (Chrome refuses it for ~1 s after Esc): a click grabs the mouse again
    if (e.button === 2) throwBottle(); else keys.mouse = true; return;            // right-click throws a bottle
  }
  if (mode === 'title' && difficultyClick(e)) return;                        // picking a difficulty doesn't start the game
  if (mode === 'map') {                                                      // the between-levels map: click the next place
    if (!mapClick(e)) return;
    levelNo++; reset(true); mode = 'play';
    try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {}
    return;
  }
  if (mode === 'win' && clock() - winAt < 3) return;                         // let the win screen land before a click can skip it
  if (mode !== 'paused') { if (mode === 'title' || mode === 'win') { levelNo = 0; tokensBase = 0; RUN = { start: clock(), kills: 0, deaths: 0, bosses: 0, time: 0, sudo: [] }; } reset(); } // dying replays the same level; winning starts over
  mode = 'play';
  try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {} // some embedded views refuse it; arrows still turn
});
addEventListener('mouseup', () => { keys.mouse = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());                     // right-click is the bottle throw, not a menu
addEventListener('mousemove', e => { if (document.pointerLockElement === cv) mouseDX += e.movementX; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play') { mode = 'paused'; keys.mouse = false; } });
addEventListener('keydown', e => { keys[e.code] = true; if (!P) return; if (e.code === 'Digit1') P.weapon = 'pistol'; if (e.code === 'Digit2' && P.hasShotgun && gunAt < 0) P.weapon = 'shotgun'; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('keydown', e => {                                                 // R on the death screen: load the sudo save
  if (e.code !== 'KeyR' || mode !== 'dead' || !canSudo()) return;
  initAudio(); sudoLoad(); mode = 'play';
  try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {}
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const bigtitle = document.getElementById('bigtitle'), logo = document.getElementById('logo');
fitScreen(); addEventListener('resize', fitScreen); // ui.js: canvas pixels = displayed pixels
ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SW, SH); text('loading...', SW / 2, SH / 2, 12, '#fff');
loaded.then(() => {
  floorImg = viewCtx.createImageData(W, VH - HALF - 1); floorBuf = new Uint32Array(floorImg.data.buffer);
  makeProps();
  for (const l of LEVELS) for (const spec of Object.values(l.walls || {})) if (spec.includes('|')) IMG[spec] = wallDeco(spec);
  SPRITE_SHEETS.minihorse = SPRITE_SHEETS.greenhorse = SPRITE_SHEETS.laserhorse = SPRITE_SHEETS.horse;
  IMG.sheet_laserhorse = tintSheet(IMG.sheet_horse, '#ff1fc8');                   // laser horses: hot magenta
  makeChatSprites();                                                               // WhatsApp Horse's bubbles and ticks
  IMG.bullets = tintSheet(IMG.ammo, '#e8b830');                                    // the bullet box: the shell box washed brass
  IMG.sheet_minihorse = tintSheet(IMG.sheet_horse, '#1f4dff'); IMG.sheet_greenhorse = tintSheet(IMG.sheet_horse, '#16c534');
  buildUI(); // ui.js
  reset();
  requestAnimationFrame(frame);
});
