'use strict';
// EVIL HORSE GAME: a raycaster at 320x200. Plain scripts (no modules) so index.html opens straight from disk.

// Screen is SW x SH; the 3D view (W x VH) is rendered offscreen and sits at VX,VY inside the frame drawn by ui.js.
const SW = 320, SH = 200, W = 244, VH = 184, VX = 52, VY = 8, HALF = VH / 2, PLANE = 0.66;
const cv = document.getElementById('game'), screenCtx = cv.getContext('2d');
const view = document.createElement('canvas'); view.width = W; view.height = VH;
const viewCtx = view.getContext('2d');
let ctx = screenCtx; // everything draws through ctx; render() points it at the view and back
const SOLID = { '#': 'wall1', '%': 'wall2', '&': 'wall3', 'X': 'exit', 'B': 'wall4', 'H': 'wall5' };

// name: [path, shrink-to width, height]  (shrinking is what makes it look cheap)
const SRC = {
  wall1: ['assets/textures/bark/bark_brown_02.jpg', 64, 64],
  wall2: ['assets/textures/bark/bark_willow.jpg', 64, 64],
  wall3: ['assets/textures/bark/bark_platanus.jpg', 64, 64],
  wall4: ['assets/textures/barn/old_planks_02.jpg', 64, 64],                // barn
  wall5: ['assets/textures/barn/distressed_painted_planks.jpg', 64, 64],    // farmhouse, silo, tractor
  exit: ['assets/sprites/exit_wall.png', 64, 64],
  floor: ['assets/textures/ground/burned_ground_01.jpg', 64, 64],
  sky: ['assets/textures/sky/evil_sky.png', 1024, 512], // tools/make_evil_sky.py: hell sky with the face as the sun
  bark: ['assets/textures/bark/bark_brown_02.jpg'], bottle: ['assets/ui/bottle.png'], oil: ['assets/ui/oil.png'], frame: ['assets/ui/frame.png'], silhouette: ['assets/ui/silhouette.png'], // full-resolution, for the crisp UI (ui.js)
  crosshair: ['assets/textures/ui/crosshair-007.png', 14, 14],
  health: ['assets/sprites/health.png'], ammo: ['assets/sprites/ammo.png'], fireball: ['assets/sprites/fireball.png'],
};
for (const [name, sheet] of Object.entries(SPRITE_SHEETS)) SRC['sheet_' + name] = [sheet.image]; // from assets/sprites/sprites.js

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
const loaded = Promise.all(Object.entries(SRC).map(([name, [path, w, h]]) => new Promise(done => {
  const img = new Image();
  img.onload = () => { IMG[name] = toCanvas(img, w || img.width, h || img.height); done(); };
  img.onerror = () => { console.warn('missing texture', path); IMG[name] = missing(w || 64, h || 64); done(); };
  img.src = path;
})));

// ---------- sound (synth, no files) ----------
let AC, NOISE;
function sfx(kind, vol = 1) {
  if (!AC) return;
  const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
  const env = (peak, len) => { g.gain.setValueAtTime(peak * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); };
  if (kind === 'shot') {
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(); s.buffer = NOISE; f.type = 'lowpass';
    f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(150, t + 0.3);
    env(0.7, 0.35); s.connect(f).connect(g); s.start(t); return;
  }
  const o = AC.createOscillator(); o.connect(g);
  const f = o.frequency;
  if (kind === 'neigh') {
    o.type = 'sawtooth'; f.setValueAtTime(500, t); f.linearRampToValueAtTime(950, t + 0.12); f.linearRampToValueAtTime(320, t + 0.7);
    const lfo = AC.createOscillator(), depth = AC.createGain(); lfo.frequency.value = 28; depth.gain.value = 90;
    lfo.connect(depth).connect(f); lfo.start(t); lfo.stop(t + 0.7); env(0.12, 0.7);
  } else if (kind === 'hurt') { o.type = 'square'; f.setValueAtTime(160, t); f.exponentialRampToValueAtTime(50, t + 0.25); env(0.25, 0.25); }
  else if (kind === 'die') { o.type = 'sawtooth'; f.setValueAtTime(420, t); f.exponentialRampToValueAtTime(60, t + 0.9); env(0.18, 0.9); }
  else if (kind === 'pickup') { o.type = 'square'; f.setValueAtTime(600, t); f.exponentialRampToValueAtTime(1400, t + 0.12); env(0.1, 0.15); }
  else if (kind === 'spit') { o.type = 'triangle'; f.setValueAtTime(900, t); f.exponentialRampToValueAtTime(200, t + 0.3); env(0.15, 0.3); }
  else { o.type = 'square'; f.value = 90; env(0.1, 0.06); } // click (empty)
  o.start(t); o.stop(t + 1);
}
function initAudio() {
  if (AC) return AC.resume();
  AC = new (window.AudioContext || window.webkitAudioContext)();
  NOISE = AC.createBuffer(1, AC.sampleRate * 0.4, AC.sampleRate);
  const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// ---------- world ----------
let map, P, things, mode = 'title';
const zbuf = new Float32Array(W);
const isHorse = t => t.kind === 'horse' || t.kind === 'firehorse';

function reset() {
  map = LEVEL.map(r => r.split(''));
  P = { x: 0, y: 0, dx: 1, dy: 0, px: 0, py: PLANE, hp: 100, ammo: 20, cd: 0, flash: 0, hurt: 0, glow: 0, bob: 0, kills: 0, total: 0 };
  things = [];
  map.forEach((row, y) => row.forEach((c, x) => {
    const at = { x: x + 0.5, y: y + 0.5 };
    if (c === 'P') Object.assign(P, at);
    else if (c === 'h') things.push({ ...at, kind: 'horse', hp: 60, size: 0.8 }); // size = drawn height only
    else if (c === 'f') things.push({ ...at, kind: 'firehorse', hp: 45, size: 0.8 });
    else if (c === '+') things.push({ ...at, kind: 'health', size: 0.42 }); // the 5W-30 oil can
    else if (c === 'a') things.push({ ...at, kind: 'ammo', size: 0.35 });
    else return;
    row[x] = '.';
  }));
  for (const t of things) if (isHorse(t)) Object.assign(t, { state: 'idle', cd: 1, pain: 0, attack: 0, anim: Math.random() * 2, vx: 0, vy: 0 });
  P.total = things.filter(isHorse).length;
}

const blockedBy = (x, y) => { const c = map[Math.floor(y)]?.[Math.floor(x)]; return c === undefined ? '#' : (c in SOLID ? c : null); };
function move(e, mx, my, r) { // slide along walls; returns the wall char it bumped, if any
  const bx = mx && blockedBy(e.x + mx + Math.sign(mx) * r, e.y); if (!bx) e.x += mx;
  const by = my && blockedBy(e.x, e.y + my + Math.sign(my) * r); if (!by) e.y += my;
  return bx || by;
}
function castRay(ox, oy, rx, ry) { // DDA; dist is along the ray in units of its length
  let mx = Math.floor(ox), my = Math.floor(oy), side = 0;
  const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
  const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
  let sdx = (rx < 0 ? ox - mx : mx + 1 - ox) * ddx, sdy = (ry < 0 ? oy - my : my + 1 - oy) * ddy;
  for (let i = 0; i < 64; i++) {
    if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
    if (blockedBy(mx, my)) break;
  }
  const dist = side === 0 ? sdx - ddx : sdy - ddy;
  const hit = side === 0 ? oy + dist * ry : ox + dist * rx;
  return { dist, side, cell: blockedBy(mx, my) || '#', wallX: hit - Math.floor(hit) };
}
function sees(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  return castRay(a.x, a.y, dx / d, dy / d).dist > d;
}

// ---------- gameplay ----------
function damage(n) {
  if (mode !== 'play') return;
  P.hp -= n; P.hurt = 0.6; sfx('hurt');
  if (P.hp <= 0) { P.hp = 0; mode = 'dead'; document.exitPointerLock?.(); }
}
function hurtHorse(t, n) {
  t.hp -= n; t.state = 'chase';
  if (t.hp <= 0) { t.state = 'dead'; P.kills++; sfx('die'); }
  else { t.pain = 0.25; if (Math.random() < 0.4) sfx('neigh', 0.7); }
}
function shoot() {
  if (P.cd > 0) return;
  if (P.ammo <= 0) { sfx('click'); P.cd = 0.3; return; }
  P.ammo--; P.cd = 0.8; P.flash = 0.12; sfx('shot');
  for (const t of things) if (isHorse(t) && t.state === 'idle' && Math.hypot(t.x - P.x, t.y - P.y) < 12) t.state = 'chase';
  const a0 = Math.atan2(P.dy, P.dx);
  for (let i = 0; i < 7; i++) { // pellets
    const a = a0 + (Math.random() - 0.5) * 0.12, rx = Math.cos(a), ry = Math.sin(a);
    let best = null, bd = castRay(P.x, P.y, rx, ry).dist;
    for (const t of things) {
      if (!isHorse(t) || t.hp <= 0) continue;
      const ex = t.x - P.x, ey = t.y - P.y, along = ex * rx + ey * ry;
      if (along > 0 && along < bd && Math.abs(ex * ry - ey * rx) < 0.35) { best = t; bd = along; }
    }
    if (best) hurtHorse(best, 10 + Math.random() * 6);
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
  if (len) {
    mx *= 3.2 * dt / len; my *= 3.2 * dt / len; P.bob += dt * 10;
    if (move(P, mx, my, 0.25) === 'X') { mode = 'win'; document.exitPointerLock?.(); }
  }
  if (keys.Space || keys.mouse) shoot();
  P.cd -= dt; P.flash -= dt; P.hurt = Math.max(0, P.hurt - dt); P.glow = Math.max(0, P.glow - dt);

  for (const t of things) {
    if (t.gone) continue;
    const ex = P.x - t.x, ey = P.y - t.y, d = Math.hypot(ex, ey);
    if (t.kind === 'fireball') {
      if (move(t, t.vx * dt, t.vy * dt, 0.05)) t.gone = true;
      else if (d < 0.4) { t.gone = true; damage(12); }
      continue;
    }
    if (t.kind === 'health' || t.kind === 'ammo') {
      if (d < 0.6 && (t.kind === 'health' ? P.hp < 100 : P.ammo < 50)) {
        t.gone = true; P.glow = 0.3; sfx('pickup');
        if (t.kind === 'health') P.hp = Math.min(100, P.hp + 25); else P.ammo = Math.min(50, P.ammo + 8);
      }
      continue;
    }
    if (t.state === 'dead') continue;
    t.cd -= dt; t.pain -= dt; t.attack -= dt;
    if (t.state === 'idle') {
      if (d < 14 && sees(t, P)) { t.state = 'chase'; sfx('neigh', Math.max(0.2, 1 - d / 14)); }
      continue;
    }
    if (t.pain > 0) continue;
    const fire = t.kind === 'firehorse';
    if (!fire && d < 0.9) { // bite/kick
      t.vx = t.vy = 0;
      if (t.cd <= 0) { t.cd = 1; t.attack = 0.35; damage(5 + Math.random() * 5); }
      continue;
    }
    if (fire && d < 9 && t.cd <= 0 && sees(t, P)) {
      t.cd = 1.8 + Math.random(); t.attack = 0.4; sfx('spit', 0.6);
      things.push({ kind: 'fireball', x: t.x, y: t.y, vx: ex / d * 5, vy: ey / d * 5, size: 0.42, z: 0.3 }); // size = drawn height only (the bottle is bigger than the old fireball)
    }
    if (d > (fire ? 3 : 0.8)) {
      const sp = fire ? 1.4 : 2.4;
      t.vx = ex / d * sp; t.vy = ey / d * sp; t.anim += dt * (fire ? 6 : 9);
      move(t, t.vx * dt, t.vy * dt, 0.3);
    }
  }
}

// ---------- rendering ----------
let floorPat;
// Returns [image, sx, sy, sw, sh]. Horses: pick the animation from their state, and the angle row from
// where the player stands relative to the way the horse faces. The r* fields are drawing bookkeeping only.
function spriteFor(t, now) {
  if (!isHorse(t)) {
    const img = IMG[t.kind];
    if (t.kind === 'fireball') return [img, (Math.floor(now * 14) % 8) * 48, 0, 48, 48, false]; // a Fireball bottle, tumbling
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
  const name = dead ? 'death' : t.pain > 0 ? 'pain' : t.attack > 0 ? 'attack' : moved ? (t.kind === 'horse' ? 'run' : 'walk') : 'idle';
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

  // floor: one pattern-filled row per scanline, pattern transformed into world space
  const lx = P.dx - P.px, ly = P.dy - P.py, S = 64;
  for (let y = HALF + 1; y < VH; y++) {
    const rd = HALF / (y - HALF);
    const Dx = S * rd * 2 * P.px / W, Dy = S * rd * 2 * P.py / W;
    floorPat.setTransform(new DOMMatrix([Dx, Dy, -Dy, Dx, S * (P.x + rd * lx) + y * Dy, S * (P.y + rd * ly) - y * Dx]).inverse());
    ctx.fillStyle = floorPat; ctx.fillRect(0, y, W, 1);
    ctx.fillStyle = `rgba(25,0,0,${Math.min(0.9, rd / 9)})`; ctx.fillRect(0, y, W, 1);
  }

  // walls
  for (let x = 0; x < W; x++) {
    const cam = 2 * x / W - 1, rx = P.dx + P.px * cam, ry = P.dy + P.py * cam;
    const hit = castRay(P.x, P.y, rx, ry), tex = IMG[SOLID[hit.cell]];
    zbuf[x] = hit.dist;
    const lh = VH / hit.dist, top = HALF - lh / 2;
    let tx = Math.floor(hit.wallX * tex.width);
    if ((hit.side === 0 && rx > 0) || (hit.side === 1 && ry < 0)) tx = tex.width - tx - 1;
    ctx.drawImage(tex, tx, 0, 1, tex.height, x, top, 1, lh);
    ctx.fillStyle = `rgba(25,0,0,${Math.min(0.9, hit.dist / 9 + hit.side * 0.2)})`; ctx.fillRect(x, top, 1, lh);
  }

  // sprites, far to near, clipped per column against the wall depth
  const inv = 1 / (P.px * P.dy - P.dx * P.py);
  const vis = things.filter(t => !t.gone).map(t => {
    const rx = t.x - P.x, ry = t.y - P.y;
    return { t, tx: inv * (P.dy * rx - P.dx * ry), ty: inv * (-P.py * rx + P.px * ry) };
  }).filter(s => s.ty > 0.1).sort((a, b) => b.ty - a.ty);
  for (const { t, tx, ty } of vis) {
    const [img, sx, sy, sw, sh, flip] = spriteFor(t, now), h = t.size * VH / ty, w = h * sw / sh;
    const top = HALF + HALF / ty - h - (t.z || 0) * VH / ty, left = (W / 2) * (1 + tx / ty) - w / 2;
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + w); x++) {
      const col = Math.floor((x - left) * sw / w);
      if (ty < zbuf[x]) ctx.drawImage(img, sx + (flip ? sw - 1 - col : col), sy, 1, sh, x, top, 1, h);
    }
  }

  // gun + crosshair
  const moving = keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || keys.ArrowUp || keys.ArrowDown;
  const bx = moving ? Math.sin(P.bob) * 6 : 0, by = moving ? Math.abs(Math.cos(P.bob)) * 5 : 0, recoil = P.flash > 0 ? 6 : 0;
  if (P.flash > 0 && !flashOn) shotAt = now; flashOn = P.flash > 0;
  const gun = SPRITE_SHEETS.shotgun, ga = gun.animations, since = now - shotAt;
  const fireLen = ga.fire.frames.length / ga.fire.fps;
  const gf = since < fireLen ? ga.fire.frames[Math.floor(since * ga.fire.fps)]
    : since > 0.3 && since < 0.62 ? ga.reload.frames[0] : ga.idle.frames[0]; // pump during the shot cooldown
  const gw = 256, gh = gw * gun.frameHeight / gun.frameWidth;
  ctx.drawImage(IMG.sheet_shotgun, gf * gun.frameWidth, 0, gun.frameWidth, gun.frameHeight, W / 2 - gw / 2 + bx, VH - gh + 4 + by + recoil, gw, gh);
  ctx.drawImage(IMG.crosshair, W / 2 - 7, HALF - 7);

  if (P.hurt > 0) { ctx.fillStyle = `rgba(255,0,0,${P.hurt * 0.6})`; ctx.fillRect(0, 0, W, VH); }
  if (P.glow > 0) { ctx.fillStyle = `rgba(255,255,0,${P.glow * 0.5})`; ctx.fillRect(0, 0, W, VH); }
  text(`HORSES ${P.kills}/${P.total}`, 4, 12, 9, '#ff4', 'left', '"Comic Sans MS", "Comic Sans", cursive');

  ctx = screenCtx; drawScreen(now); // bark frame, bars, slots around the view (ui.js)
}

function overlay(title, lines, color, gif) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(VX, VY, W, VH);
  if (!gif) text(title, VX + W / 2, 70, 28, color); // the title screen shows the animated gif (#bigtitle) instead of text
  lines.forEach((l, i) => text(l, VX + W / 2, (gif ? 112 : 98) + i * 13, 9, '#fff', 'center', '"Comic Sans MS", "Comic Sans", cursive'));
}

// ---------- loop + input ----------
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (mode === 'play') update(dt);
  if (mode === 'title') { ctx = viewCtx; ctx.imageSmoothingEnabled = false; drawSky(VH); ctx = screenCtx; drawScreen(now / 1000); }
  else render(now / 1000);
  bigtitle.style.display = mode === 'title' ? 'block' : 'none';
  if (mode === 'title') overlay('EVIL HORSE GAME', ['the horses have gone wrong.', 'WASD move, mouse / arrows turn', 'click or space to shoot', 'walk into the EXIT wall to escape', 'CLICK TO START'], '#f22', true);
  if (mode === 'paused') overlay('PAUSED', ['click to carry on'], '#fd3');
  if (mode === 'dead') overlay('TRAMPLED', [`you got ${P.kills} of ${P.total} horses`, 'click to try again'], '#f22');
  if (mode === 'win') overlay('YOU ESCAPED', [`horses put down: ${P.kills} of ${P.total}`, 'click to play again'], '#4f4');
  requestAnimationFrame(frame);
}

cv.addEventListener('mousedown', () => {
  initAudio();
  if (mode === 'play') { keys.mouse = true; return; }
  if (mode !== 'paused') reset();
  mode = 'play';
  try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {} // some embedded views refuse it; arrows still turn
});
addEventListener('mouseup', () => { keys.mouse = false; });
addEventListener('mousemove', e => { if (document.pointerLockElement === cv) mouseDX += e.movementX; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play') { mode = 'paused'; keys.mouse = false; } });
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const bigtitle = document.getElementById('bigtitle');
fitScreen(); addEventListener('resize', fitScreen); // ui.js: canvas pixels = displayed pixels
ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SW, SH); text('loading...', SW / 2, SH / 2, 12, '#fff');
loaded.then(() => {
  floorPat = viewCtx.createPattern(IMG.floor, 'repeat');
  buildUI(); // ui.js
  reset();
  requestAnimationFrame(frame);
});
