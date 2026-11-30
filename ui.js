'use strict';
// The UI is drawn at the real display resolution (smooth and crisp); only the 3D view inside it stays chunky.
// Layout is in 320x200 "logical" units scaled by UIS. Frame layout copied from the reference clip, then made evil:
// blood-soaked bark, red vignette, eyes watching from the dark. Never pixelated.
// The animated flaming title is the <img id="logo"> / <img id="bigtitle"> in index.html (canvas can't animate a gif).
// Uses globals from game.js (cv, IMG, SPRITE_SHEETS, P, things, view, screenCtx, SW, SH, VX, VY, W, VH) only when called.

let FRAME, OVERLAY, UIS = 1, uiBuilt = false;
const SIL = [];                                   // black silhouettes of the horse's trot, for the gold frame
const rng = (() => { let s = 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // same junk every load
const JANK = { num: 'Chiller, Jokerman, Papyrus, "Comic Sans MS", cursive' };
const GOLD = { x: 4, y: 144, w: 44, h: 44 * 523 / 428, in: [0.1308, 0.1128, 0.7383, 0.7782] }; // picture frame + its opening (assets/ui/frame.json)
const EYES = [[303, 138, 0], [312, 158, 2], [304, 176, 4], [311, 191, 1]];                      // pairs of eyes in the dark bark, [x, y, phase]

let headInFrame = false;                          // Shift+A swaps the horse in the gold frame for the head silhouette
addEventListener('keydown', e => { if (e.code === 'KeyA' && e.shiftKey && !e.repeat) headInFrame = !headInFrame; });

function fitScreen() { // canvas pixels = displayed pixels, so nothing in the UI is ever upscaled
  const dpr = Math.max(1, window.devicePixelRatio || 1), r = cv.getBoundingClientRect();
  cv.width = Math.max(SW, Math.round(r.width * dpr)); cv.height = Math.round(cv.width * SH / SW);
  UIS = cv.width / SW;
  if (uiBuilt) buildUI();
  screenCtx.setTransform(UIS, 0, 0, UIS, 0, 0);
}

function twigs(g, n) { // pale and dark crooked lines over the bark photo
  for (let i = 0; i < n; i++) {
    let x = rng() * SW, y = rng() * SH, a = rng() * Math.PI * 2;
    g.strokeStyle = rng() < 0.6 ? 'rgba(205,170,150,0.7)' : 'rgba(25,5,5,0.85)'; g.lineWidth = rng() < 0.2 ? 2 : 1; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { a += (rng() - 0.5) * 1.4; x += Math.cos(a) * (5 + rng() * 9); y += Math.sin(a) * (5 + rng() * 9); g.lineTo(x, y); }
    g.stroke();
  }
}

function shells(g, x, y, n, w) { // little red shotgun shells with brass bases, drawn as vectors
  for (let i = 0; i < n; i++) {
    const sx = x + i * (w + 1);
    g.fillStyle = '#c01818'; g.fillRect(sx, y, w, w * 1.9); g.fillStyle = '#d8b040'; g.fillRect(sx, y + w * 1.9, w, w * 0.7);
    g.strokeStyle = '#300'; g.lineWidth = 0.4; g.strokeRect(sx, y, w, w * 2.6);
  }
}

function slot(g, x, y, chosen, draw) {
  g.fillStyle = chosen ? '#e8b820' : '#2a1a0a'; g.fillRect(x - 2, y - 2, 24, 26);
  g.fillStyle = '#efd9a0'; g.fillRect(x - 1, y - 1, 22, 24);
  draw(x, y);
  g.fillStyle = 'rgba(150,0,0,0.55)';                                           // blood smears on the slot
  g.beginPath(); g.ellipse(x + 4 + rng() * 12, y + 3 + rng() * 14, 2 + rng() * 3, 1 + rng() * 2, rng() * 3, 0, 7); g.fill();
}

function buildSilhouettes() {
  SIL.length = 0;
  const sh = SPRITE_SHEETS.horse, a = sh.animations.walk, w = Math.ceil(30 * UIS), h = Math.ceil(22 * UIS);
  for (let f = 0; f < a.frames; f++) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(IMG.sheet_horse, f * sh.frameWidth, a.row * sh.frameHeight, sh.frameWidth, sh.frameHeight, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    SIL.push(c);
  }
}

function buildFrame() {
  FRAME = document.createElement('canvas'); FRAME.width = cv.width; FRAME.height = cv.height;
  const g = FRAME.getContext('2d'); g.scale(UIS, UIS); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const bark = g.createPattern(IMG.bark, 'repeat'); bark.setTransform(new DOMMatrix().scale(80 / IMG.bark.width)); // photo, tiled at ~80 units
  g.fillStyle = bark; g.fillRect(0, 0, SW, SH);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(200,45,40)'; g.fillRect(0, 0, SW, SH); g.globalCompositeOperation = 'source-over'; // soaked in blood
  twigs(g, 80);
  const dark = g.createRadialGradient(SW / 2, SH / 2, 40, SW / 2, SH / 2, 230); dark.addColorStop(0, 'rgba(0,0,0,0)'); dark.addColorStop(1, 'rgba(0,0,0,0.8)');
  g.fillStyle = dark; g.fillRect(0, 0, SW, SH);
  g.fillStyle = '#000'; g.fillRect(VX - 1, VY - 1, W + 2, VH + 2);               // hard edge round the 3D view

  // the user's gold picture frame around a sickly green box (the reference's stance indicator)
  const [fx, fy, fw, fh] = [GOLD.x, GOLD.y, GOLD.w, GOLD.h], [ix, iy, iw, ih] = GOLD.in;
  g.fillStyle = '#17ff17'; g.fillRect(fx + fw * ix, fy + fh * iy, fw * iw, fh * ih);
  g.drawImage(IMG.frame, fx, fy, fw, fh);

  // icon boxes under the bars: shells (clipped at the edge), the 5W-30 oil can (health), horse head
  const box = (x, draw) => { g.fillStyle = '#eee'; g.fillRect(x, 126, 9, 9); g.strokeStyle = '#222'; g.lineWidth = 0.6; g.strokeRect(x + 0.3, 126.3, 8.4, 8.4); draw(x); };
  box(0, x => shells(g, x + 1.5, 128, 2, 2.3));
  box(13, x => g.drawImage(IMG.oil, x + 1.8, 126.8, 5.4, 7.8));
  box(30, x => g.drawImage(SIL[0], x + 0.5, 127, 8, 6));

  // right-hand weapon column: dingy parchment slots like the reference
  slot(g, 299, 14, true, () => {});                                                // the gun icon is drawn live (weaponIcon), since P does not exist yet
  slot(g, 299, 42, false, (x, y) => shells(g, x + 4, y + 4, 3, 3));
  slot(g, 299, 70, false, (x, y) => g.drawImage(IMG.oil, x + 3.5, y + 0.5, 13, 18.7));   // health: 5W-30 oil
  slot(g, 299, 98, false, (x, y) => g.drawImage(IMG.bottle, x + 5, y + 1, 10, 20));      // the fire horses' ammo
}

function buildOverlay() { // drawn on top of the 3D view: red vignette round its edge
  OVERLAY = document.createElement('canvas'); OVERLAY.width = cv.width; OVERLAY.height = cv.height;
  const g = OVERLAY.getContext('2d'); g.scale(UIS, UIS);
  g.save(); g.beginPath(); g.rect(VX, VY, W, VH); g.clip();
  const v = g.createRadialGradient(VX + W / 2, VY + VH / 2, 55, VX + W / 2, VY + VH / 2, 160); v.addColorStop(0, 'rgba(70,0,0,0)'); v.addColorStop(1, 'rgba(70,0,0,0.62)');
  g.fillStyle = v; g.fillRect(VX, VY, W, VH); g.restore();
}

function buildUI() { buildSilhouettes(); buildFrame(); buildOverlay(); uiBuilt = true; }

function crosshair(g) { // big solid red cross; it kicks a little bigger when you fire
  const cx = VX + W / 2, cy = VY + VH / 2, s = 42 * (P.flash > 0 ? 1.18 : 1);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 2 * UIS; g.drawImage(IMG.xhair, cx - s / 2, cy - s / 2, s, s); g.restore();
}

const evilWord = document.getElementById('evilword');
function outlined(g, s, x, y, fill, font, align = 'center') { g.font = font; g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = 2.2; g.strokeStyle = '#000'; g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y); }

function bossBarAndMessages(g, now) {
  if (msg && now >= msg.from && now < msg.until) outlined(g, msg.text, VX + W / 2, VY + 30, '#ff3a2a', `10px ${JANK.num}`);   // banner: level names, locked door...
  const showing = now - tokenAt < TOKEN_SECS, held = tokens - (showing ? 1 : 0);                                          // the new token only counts once it has flown in
  if (held > 0) {                                                                                                         // the tokens you hold
    g.drawImage(IMG.token, VX + 3, VY + 15, 11, 11); outlined(g, 'x' + held, VX + 16, VY + 24, '#ffe14a', `8px ${JANK.num}`, 'left');
  }
  if (P.totem) g.drawImage(IMG.ibiza, VX + 3, VY + 29, 19, 19 * IMG.ibiza.height / IMG.ibiza.width);                       // the held totem
  const boss = things.find(t => t.kind === 'boss' && !t.minion && t.state !== 'dead');
  if (boss && boss.hidden && !showing) {                                                                                 // the boss has vanished: make it impossible to miss
    const left = things.filter(m => m.minion && m.state !== 'dead').length, on = Math.floor(now * 3) % 2;
    g.fillStyle = `rgba(40,70,160,${0.12 + 0.06 * on})`; g.fillRect(VX, VY, W, VH);
    outlined(g, 'THE BOSS HAS VANISHED', VX + W / 2, VY + 46, on ? '#fff' : '#9cf', `11px ${JANK.num}`);
    outlined(g, `KILL THE WAVE FIRST - ${left} LEFT`, VX + W / 2, VY + 60, '#ffe14a', `9px ${JANK.num}`);
  }
  if (boss && !showing && P.gateOpen) {                                                                                                 // boss health bar along the bottom of the view
    const x = VX + 26, y = VY + VH - 12, w = W - 52;
    outlined(g, boss.name + (boss.hidden ? ' - VANISHED' : ''), VX + W / 2, y - 3, boss.hidden ? '#9cf' : '#ff3a2a', `9px ${JANK.num}`);
    g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, 7); g.fillStyle = '#400'; g.fillRect(x, y, w, 5);
    g.fillStyle = boss.hidden ? '#667' : boss.phase > 0 && Math.floor(now * 12) % 2 ? '#fff' : '#e00000'; g.fillRect(x, y, w * Math.max(0, boss.hp) / boss.maxhp, 5);
    g.fillStyle = '#000'; for (let k = 1; k <= boss.nWaves; k++) g.fillRect(x + w * (1 - k / (boss.nWaves + 1)) - 1, y, 2, 5);   // stage breaks
  }
}

function weaponIcon(g) { // the gun you hold, in the first slot of the right-hand column
  if (P.weapon === 'pistol') g.drawImage(IMG.sheet_pistol, 170, 85, 130, 95, 300, 18, 18, 13); else g.drawImage(IMG.sheet_shotgun, 110, 30, 170, 150, 300, 17, 18, 16);
}

// The shotgun unlock: it slowly comes down out of the sky inside a bright beam of light, hangs there, then fades into your hands.
function gunShow(g, now) {
  const t = now - gunAt; if (t < 0 || t > GUN_SECS) return;
  const cx = VX + W / 2, fade = Math.min(1, (GUN_SECS - t) / 0.8), p = Math.min(1, t / (GUN_SECS - 1)), ease = 1 - (1 - p) * (1 - p) * (1 - p);
  const y = VY - 70 + ease * 150, flick = 0.8 + 0.2 * Math.sin(t * 23);
  g.save(); g.beginPath(); g.rect(VX, VY, W, VH); g.clip(); g.globalAlpha = fade;
  g.fillStyle = `rgba(0,0,0,${0.5 * Math.min(1, t * 2)})`; g.fillRect(VX, VY, W, VH);
  const beam = g.createLinearGradient(0, VY, 0, VY + VH); beam.addColorStop(0, `rgba(255,255,255,${0.95 * flick})`); beam.addColorStop(1, `rgba(255,255,230,${0.25 * flick})`);
  g.fillStyle = beam; g.beginPath(); g.moveTo(cx - 12, VY); g.lineTo(cx + 12, VY); g.lineTo(cx + 60, VY + VH); g.lineTo(cx - 60, VY + VH); g.fill();
  const glow = g.createRadialGradient(cx, y + 50, 0, cx, y + 50, 90); glow.addColorStop(0, `rgba(255,255,255,${flick})`); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(cx - 90, y - 40, 180, 180);
  g.drawImage(IMG.sheet_shotgun, 0, 0, 320, 180, cx - 182, y - 40, 260, 146);   // the whole frame, so the barrel shows
  outlined(g, 'THE SHOTGUN', cx, VY + 20, '#fff', `10px ${JANK.num}`); outlined(g, 'IS YOURS', cx, VY + 33, '#ffe14a', `10px ${JANK.num}`);
  g.restore();
}

// Minimap (top-right of the view, M toggles). Walls are cached per map; only awake horses show, so you still have to find the sleepers.
let miniOn = true, miniKey = null, miniImg = null;
addEventListener('keydown', e => { if (e.code === 'KeyM') miniOn = !miniOn; });
function minimap(g) {
  if (!miniOn || mode !== 'play' || !map) return;
  const w = map[0].length, h = map.length, s = Math.min(70 / w, 88 / h), mw = w * s, mh = h * s, x0 = VX + W - mw - 4, y0 = VY + 4;
  const key = map.length + ':' + levelNo + ':' + P.gateOpen + P.gateShut;
  if (key !== miniKey) {                                                                                  // redraw the cached walls when the level or gate changes
    miniKey = key; miniImg = document.createElement('canvas'); miniImg.width = Math.ceil(mw); miniImg.height = Math.ceil(mh);
    const m = miniImg.getContext('2d');
    map.forEach((r, y) => r.forEach((c, x) => { if (c in SOLID) { m.fillStyle = c === 'X' ? '#2e2' : c === 'G' ? '#fc2' : '#8a6a50'; m.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s)); } }));
  }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x0 - 1, y0 - 1, mw + 2, mh + 2); g.drawImage(miniImg, x0, y0);
  const dot = (x, y, c, r) => { g.fillStyle = c; g.fillRect(x0 + x * s - r / 2, y0 + y * s - r / 2, r, r); };
  for (const t of things) if (!t.gone && ((isEnemy(t) && t.state === 'chase' && !t.hidden) || t.kind === 'ibiza')) dot(t.x, t.y, t.kind === 'ibiza' ? '#6ff' : t.kind === 'boss' ? '#f0f' : '#f33', t.kind === 'boss' ? 3 : 1.6);
  dot(P.x, P.y, '#ff0', 2.4); g.strokeStyle = '#ff0'; g.beginPath(); g.moveTo(x0 + P.x * s, y0 + P.y * s); g.lineTo(x0 + (P.x + P.dx * 2.5) * s, y0 + (P.y + P.dy * 2.5) * s); g.stroke();
}

// The Evil Token: a deliberately crappy animation. Stepped (low frame rate) pop-in, jittery shaking and spinning, flashing backdrop,
// confetti, then it slides in a straight line to the token counter. EVIL is the fire-lettered gif, TOKEN is plain text.
function tokenShow(g, now) {
  const t = now - tokenAt, cx = VX + W / 2, step = Math.floor(t * 9), j = a => ((step * 7919 + a * 104729) % 1000) / 1000 - 0.5;   // j(): the same "random" for a whole step
  if (t < 0 || t > TOKEN_SECS) { evilWord.style.display = 'none'; return; }
  const fly = Math.max(0, (t - (TOKEN_SECS - 0.8)) / 0.8);                                                                     // last 0.8 s: fly to the counter
  g.fillStyle = `rgba(0,0,0,${0.62 * Math.min(1, t * 3) * (1 - fly)})`; g.fillRect(VX, VY, W, VH);
  if (step % 2 === 0 && fly === 0) { g.fillStyle = 'rgba(255,40,0,0.22)'; g.fillRect(VX, VY, W, VH); }                          // strobing backdrop
  const pop = t < 1 ? Math.floor(t * 8) / 8 * 1.5 : 1 + j(1) * 0.16, size = 74 * pop * (1 - fly * 0.85);
  const bx = cx + j(2) * 5, by = VY + 80 + Math.sin(step * 1.3) * 3, tx = VX + 8.5, ty = VY + 20.5;
  const x = bx + (tx - bx) * fly, y = by + (ty - by) * fly;
  if (fly === 0) for (let i = 0; i < 16; i++) { g.fillStyle = ['#ff0', '#f40', '#fff', '#f0f'][i % 4]; g.fillRect(cx + j(10 + i) * 160, VY + 40 + j(30 + i) * 110, 3, 3); }   // confetti that teleports every step
  g.save(); g.translate(x, y); g.rotate((step % 7 - 3) * 0.16 + t * 0.4); g.drawImage(IMG.token, -size / 2, -size / 2, size, size); g.restore();
  if (fly === 0) {
    outlined(g, 'YOU GOT THE', cx + j(3) * 3, VY + 20, '#fff', `10px ${JANK.num}`);
    outlined(g, 'TOKEN', cx - 2 + j(4) * 2, VY + 160, '#ff1a1a', `24px ${JANK.num}`, 'left');
    const gw = 48; Object.assign(evilWord.style, { display: 'block', left: (cx - 58) / SW * 100 + '%', top: (VY + 124 + j(5) * 3) / SH * 100 + '%', width: gw / SW * 100 + '%' });
  } else evilWord.style.display = 'none';
}

function drawScreen(now) {
  const g = screenCtx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(FRAME, 0, 0);       // crisp pre-drawn frame, 1:1 pixels
  g.setTransform(UIS, 0, 0, UIS, 0, 0);
  g.imageSmoothingEnabled = false; g.drawImage(view, VX, VY, W, VH); // only the 3D view is chunky
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(OVERLAY, 0, 0); g.setTransform(UIS, 0, 0, UIS, 0, 0);
  if (mode !== 'title') crosshair(g);
  if (P.hp < 40) {                                                  // low health: the edges throb
    const a = (0.3 + 0.3 * Math.abs(Math.sin(now * 4.5))) * (1 - P.hp / 40);
    const v = g.createRadialGradient(VX + W / 2, VY + VH / 2, 30, VX + W / 2, VY + VH / 2, 150); v.addColorStop(0, 'rgba(160,0,0,0)'); v.addColorStop(1, `rgba(160,0,0,${a * 1.6})`);
    g.fillStyle = v; g.fillRect(VX, VY, W, VH);
  }
  let near = 99;
  for (const t of things) if (isHorse(t) && t.state !== 'dead') near = Math.min(near, Math.hypot(t.x - P.x, t.y - P.y));

  const top = 68, bh = 56;                                         // bar tops and height
  const bar = (x, w, frac, paint) => {
    g.fillStyle = '#160a0a'; g.fillRect(x, top, w, bh);
    const fy = top + bh * (1 - Math.max(0, Math.min(1, frac)));
    g.save(); g.beginPath(); g.rect(x, fy, w, top + bh - fy); g.clip(); paint(x, w); g.restore();
  };
  const ak = WEAPONS[P.weapon].ammo;                                            // the bar shows the ammo of the gun in your hand
  bar(-4, 9, P[ak] / AMMO[ak].max, (x, w) => { g.fillStyle = ak === 'bullets' ? '#e8b830' : '#e00000'; g.fillRect(x, top, w, bh); });  // bullets brass, shells red
  bar(13, 9, P.hp / 100, (x, w) => { g.fillStyle = '#1590d0'; g.fillRect(x, top, w, bh); });                       // health: blue
  bar(30, 9, Math.max(0.04, 1 - near / 12), (x, w) => {                                                            // horse sense: traffic light
    g.fillStyle = '#18ee18'; g.fillRect(x, top, w, bh);
    g.fillStyle = '#f0f010'; g.fillRect(x, top, w, bh * 0.45); g.fillStyle = '#ee0000'; g.fillRect(x, top, w, bh * 0.2);
  });
  g.font = `8px ${JANK.num}`; g.textAlign = 'left';
  for (const [s, x] of [[String(P[ak]), 0], [String(Math.ceil(P.hp)), 14], [near < 12 ? '!'.repeat(Math.max(1, Math.ceil(3 - near / 4))) : '-', 32]]) {
    g.fillStyle = '#000'; g.fillText(s, x + 0.6, top - 1.4); g.fillStyle = '#ff3a2a'; g.fillText(s, x, top - 2);
  }
  const [fx, fy, fw, fh] = [GOLD.x, GOLD.y, GOLD.w, GOLD.h], [ix, iy, iw, ih] = GOLD.in;
  if (headInFrame) {                                               // Shift+A: the head silhouette fills the frame's opening, cropped like a portrait
    const ox = fx + fw * ix, oy = fy + fh * iy, ow = fw * iw, oh = fh * ih, s = IMG.silhouette, w = oh * s.width / s.height;
    g.save(); g.beginPath(); g.rect(ox, oy, ow, oh); g.clip(); g.drawImage(s, ox + (ow - w) / 2, oy, w, oh); g.restore();
  } else {                                                         // the horse trots in place
    g.drawImage(SIL[Math.floor(now * 12) % SIL.length], fx + fw * ix + (fw * iw - 29) / 2, fy + fh * (iy + ih) - 25, 29, 21);
  }
  bossBarAndMessages(g, clock()); weaponIcon(g); minimap(g); tokenShow(g, clock()); gunShow(g, clock());
  for (const [x, y, ph] of EYES) {                                 // eyes in the dark, pulsing and blinking
    if ((now * 0.35 + ph) % 1 > 0.93) continue;
    const a = 0.55 + 0.45 * Math.sin(now * 1.7 + ph * 2);
    const glow = g.createRadialGradient(x, y, 0, x, y, 6); glow.addColorStop(0, `rgba(255,40,0,${a})`); glow.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = glow; g.fillRect(x - 7, y - 6, 14, 12);
    g.fillStyle = `rgba(255,230,60,${a})`; g.beginPath(); g.ellipse(x - 2.6, y, 1.5, 0.9, 0, 0, 7); g.ellipse(x + 2.6, y, 1.5, 0.9, 0, 0, 7); g.fill();
  }
}


// The between-levels map: a deliberately crappy hand-drawn map on stained paper. Cleared places are scribbled out
// in red, and you click the next place to go there. The lines "boil" (redrawn a bit differently a few times a second)
// like a cheap cartoon. game.js shows it (mode 'map') when you walk out of a level's exit and calls mapClick on clicks.
const PLACES = [{ x: 42, y: 140, label: 'THE FARM' }, { x: 124, y: 94, label: 'THE FOREST' }, { x: 204, y: 136, label: 'THE CITY' }];
let mapNoAt = -99, mapMouse = null;
addEventListener('mousemove', e => { if (mode === 'map') mapMouse = toLogical(e); });
function toLogical(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * SW, y: (e.clientY - r.top) / r.height * SH }; }
const mapHit = (pt, i) => pt && Math.hypot(pt.x - VX - PLACES[i].x, pt.y - VY - PLACES[i].y) < 26;
function mapClick(e) { // true: the next place was clicked
  if (mapHit(toLogical(e), levelNo + 1)) { cv.style.cursor = ''; return true; }
  mapNoAt = clock(); return false;
}

function drawMapScreen(g, now) {
  let seed = Math.floor(now * 5) * 977 + 1;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, w = (v, a = 1.2) => v + (r() - 0.5) * a; // boiling wobble
  const X = x => VX + x, Y = y => VY + y;
  const scrawl = (pts, color, width = 1.2, close = false) => {
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, w(X(x)), w(Y(y))));
    if (close) g.closePath(); g.stroke();
  };
  const blob = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, w(X(x), 0.8), w(Y(y), 0.8))); g.closePath(); g.fill(); };
  const scribbleText = (s, x, y, color, size, rot = 0) => {
    g.save(); g.translate(X(x), Y(y)); g.rotate(rot + (r() - 0.5) * 0.04); g.font = `bold ${size}px "Comic Sans MS", "Comic Sans", cursive`; g.textAlign = 'center';
    g.fillStyle = color; g.fillText(s, 0, 0); g.restore();
  };
  g.save(); g.beginPath(); g.rect(VX, VY, W, VH); g.clip();

  // old stained paper with burnt edges and a coffee ring (stains are fixed, only the ink boils)
  g.fillStyle = '#d6bf86'; g.fillRect(VX, VY, W, VH);
  let s2 = 7; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${110 + r2() * 40},${70 + r2() * 30},20,${0.06 + r2() * 0.1})`; g.beginPath(); g.arc(X(r2() * W), Y(r2() * VH), 6 + r2() * 26, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(105,55,15,0.35)'; g.lineWidth = 2.5; g.beginPath(); g.arc(X(206), Y(42), 17, 0.3, 5.9); g.stroke();
  g.fillStyle = '#2a1405';
  for (const [ax, ay, bx, by] of [[0, 0, W, 0], [0, VH, W, VH], [0, 0, 0, VH], [W, 0, W, VH]]) {
    g.beginPath(); g.moveTo(X(ax), Y(ay));
    const n = 30; for (let i = 0; i <= n; i++) { const f = i / n, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, d = 2 + r2() * 6;
      g.lineTo(X(x + (ax === bx ? (ax ? -d : d) : 0)), Y(y + (ay === by ? (ay ? -d : d) : 0))); }
    g.lineTo(X(bx), Y(by)); g.fill();
  }

  // header
  scribbleText('LEVEL CLEAR!!', W / 2, 22, '#c00000', 15, -0.03);
  scribbleText(`horses slayed: ${P.kills}/${P.total}     evil tokens: ${tokens}`, W / 2, 34, '#4a2a0a', 7);

  // the road between the places: wobbly dashes
  for (let i = 0; i + 1 < PLACES.length; i++) {
    const a = PLACES[i], b = PLACES[i + 1], d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.floor(d / 7);
    for (let k = 1; k < n - 1; k++) { const f = k / n, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f + Math.sin(f * 6) * 6;
      if (k % 2) scrawl([[x, y], [x + (b.x - a.x) / n * 0.6, y + (b.y - a.y) / n * 0.6]], '#5a3410', 1.3); }
  }

  // the places, drawn like a kid did it
  const [farm, forest, city] = PLACES;
  blob([[farm.x - 9, farm.y + 6], [farm.x + 9, farm.y + 6], [farm.x + 9, farm.y - 4], [farm.x, farm.y - 12], [farm.x - 9, farm.y - 4]], '#b8231a');
  scrawl([[farm.x - 9, farm.y + 6], [farm.x + 9, farm.y + 6], [farm.x + 9, farm.y - 4], [farm.x, farm.y - 12], [farm.x - 9, farm.y - 4]], '#3a0a05', 1, true);
  scrawl([[farm.x - 3, farm.y + 6], [farm.x - 3, farm.y - 1], [farm.x + 3, farm.y - 1], [farm.x + 3, farm.y + 6]], '#fff', 0.9);
  scrawl([[farm.x - 3, farm.y - 1], [farm.x + 3, farm.y + 6]], '#fff', 0.7); scrawl([[farm.x + 3, farm.y - 1], [farm.x - 3, farm.y + 6]], '#fff', 0.7);
  for (const [dx, h] of [[-10, 14], [0, 18], [10, 13]]) {
    blob([[forest.x + dx - 6, forest.y + 4], [forest.x + dx + 6, forest.y + 4], [forest.x + dx, forest.y + 4 - h]], '#1f6a18');
    scrawl([[forest.x + dx, forest.y + 4], [forest.x + dx, forest.y + 8]], '#4a2a0a', 1.6);
  }
  for (const [dx, h, bw] of [[-11, 15, 7], [-2, 24, 8], [8, 18, 7]]) {
    blob([[city.x + dx, city.y + 7], [city.x + dx + bw, city.y + 7], [city.x + dx + bw, city.y + 7 - h], [city.x + dx, city.y + 7 - h]], '#6b6b70');
    g.fillStyle = '#f5e04a'; for (let yy = city.y + 9 - h; yy < city.y + 4; yy += 4) for (let xx = city.x + dx + 1.5; xx < city.x + dx + bw - 1; xx += 3) if (r() > 0.35) g.fillRect(X(xx), Y(yy), 1.4, 1.6);
  }
  PLACES.forEach((p, i) => scribbleText(p.label, p.x, p.y + 19, '#3a1d08', 7.5));

  // cleared places scribbled out; you are at the last one
  for (let i = 0; i <= levelNo; i++) {
    const p = PLACES[i];
    for (let k = 0; k < 2; k++) { scrawl([[p.x - 13, p.y - 13], [p.x + 13, p.y + 11]], '#d00000', 2.2); scrawl([[p.x + 13, p.y - 13], [p.x - 13, p.y + 11]], '#d00000', 2.2); }
  }
  const here = PLACES[levelNo];
  scribbleText('you are here', here.x, here.y - 26, '#3a1d08', 6.5, -0.12);
  scrawl([[here.x, here.y - 23], [here.x + 1, here.y - 15]], '#3a1d08', 1); scrawl([[here.x - 2, here.y - 17], [here.x + 1, here.y - 15], [here.x + 3, here.y - 18]], '#3a1d08', 1);

  // the next place: circled in blinking red marker, with a bouncing arrow
  const nx = PLACES[levelNo + 1], hover = mapHit(mapMouse, levelNo + 1), blink = Math.floor(now * 3) % 2 === 0 || hover;
  if (blink) { const ring = []; for (let k = 0; k <= 26; k++) { const a = k / 24 * Math.PI * 2 - 0.4; ring.push([nx.x + Math.cos(a) * (19 + k * 0.15), nx.y - 2 + Math.sin(a) * 15]); } scrawl(ring, '#e00000', hover ? 3 : 2); }
  const bob = Math.abs(Math.sin(now * 5)) * 5, ax = nx.x + 22, ay = nx.y - 30 - bob;
  scrawl([[ax + 14, ay - 10], [ax, ay]], '#e00000', 2); scrawl([[ax + 6, ay - 1], [ax, ay], [ax + 2, ay - 6]], '#e00000', 2);
  scribbleText('CLICK HERE', ax + 22, ay - 13, '#e00000', 9, 0.1);
  scribbleText('(here be horses)', nx.x, nx.y + 28, '#6a3a10', 5.5);
  cv.style.cursor = hover ? 'pointer' : 'default';

  // clicked somewhere else
  const no = now - mapNoAt;
  if (no < 1.4) { g.save(); g.translate((r() - 0.5) * 4, 0); scribbleText(`NO. CLICK ${nx.label}.`, W / 2, VH - 14, '#c00000', 11); g.restore(); }
  else scribbleText(`click ${nx.label.toLowerCase()} to go there`, W / 2, VH - 14, '#4a2a0a', 7);
  g.restore();
}