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
    const x = VX + 26, y = VY + VH - 12, w = W - 52, on = Math.floor(now * 4) % 2;
    const label = boss.name + (boss.hidden ? ' - VANISHED' : boss.final && boss.rage ? ' - ONLINE' : boss.final ? ' - last seen just now' : '');
    outlined(g, label, VX + W / 2, y - 3, boss.hidden ? '#9cf' : boss.final ? (boss.rage && on ? '#ff3a2a' : '#25d366') : '#ff3a2a', `9px ${JANK.num}`);
    g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, 7); g.fillStyle = boss.final ? '#063' : '#400'; g.fillRect(x, y, w, 5);
    g.fillStyle = boss.hidden ? '#667' : boss.phase > 0 && Math.floor(now * 12) % 2 ? '#fff' : boss.final ? (boss.rage && on ? '#ff2a1a' : '#25d366') : '#e00000'; g.fillRect(x, y, w * Math.max(0, boss.hp) / boss.maxhp, 5);
    if (boss.final && boss.warn && boss.atk) {                                                                                         // what he's winding up
      if (boss.atk.kind === 'call') { if (on) outlined(g, 'INCOMING CALL FROM WHATSAPP HORSE - GET AWAY', VX + W / 2, VY + 52, '#25d366', `10px ${JANK.num}`); }
      else outlined(g, 'WhatsApp Horse is typing...', VX + W / 2, y - 13, '#cfe', `7px ${JANK.num}`);
    }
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

// Every boss's entrance when its gate opens, like a fighting game unlocking a new character: a siren and A NEW EVIL APPROACHES!
// flashing over hazard stripes, a white flash, then speed lines - the boss slides in as a black silhouette, flashes into colour,
// and its name slams in. WhatsApp Horse gets his group-chat notification on top. The game is frozen meanwhile (BOSS_INTRO_SECS).
const SILHOUETTES = {};
function silhouette(img) { // the photo filled solid black, keeping its shape
  if (SILHOUETTES[img.src]) return SILHOUETTES[img.src];
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  return SILHOUETTES[img.src] = c;
}
function bossIntro(g, now) {
  const t = now - bossIntroAt; if (t < 0 || t > BOSS_INTRO_SECS) return;
  const boss = things.find(b => b.kind === 'boss' && !b.minion); if (!boss) return;
  const img = IMG[boss.sprite], fade = Math.max(0, (t - (BOSS_INTRO_SECS - 0.4)) / 0.4), slant = 0.22;
  g.save(); g.globalAlpha = 1 - fade;
  if (t < 1.3) {                                                                      // the warning
    g.fillStyle = '#000'; g.fillRect(0, 0, SW, SH);
    for (const y0 of [18, SH - 30]) {                                                 // hazard stripes, scrolling
      g.save(); g.beginPath(); g.rect(0, y0, SW, 12); g.clip(); g.fillStyle = '#c00000'; g.fillRect(0, y0, SW, 12);
      g.fillStyle = '#ffd400'; for (let x = -40 + (t * 120) % 24; x < SW + 24; x += 24) { g.beginPath(); g.moveTo(x, y0 + 12); g.lineTo(x + 12, y0); g.lineTo(x + 20, y0); g.lineTo(x + 8, y0 + 12); g.fill(); }
      g.restore();
    }
    const on = Math.floor(t * 8) % 2, s = 1 + Math.max(0, 0.6 - t) * 1.2;
    g.save(); g.translate(SW / 2, SH / 2); g.scale(s, s); g.transform(1, 0, -slant, 1, 0, 0);
    for (const [line, y] of [['A NEW EVIL', -6], ['APPROACHES!', 24]]) {
      g.font = '30px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 5;
      g.strokeStyle = on ? '#fff' : '#600'; g.strokeText(line, 0, y); g.fillStyle = on ? '#e00000' : '#fff'; g.fillText(line, 0, y);
    }
    g.restore();
  } else {                                                                            // the reveal
    const bg = g.createLinearGradient(0, 0, SW, SH); bg.addColorStop(0, '#2a0000'); bg.addColorStop(0.5, '#a01000'); bg.addColorStop(1, '#ff7a00');
    g.fillStyle = bg; g.fillRect(0, 0, SW, SH);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;          // speed lines rushing left
    g.strokeStyle = 'rgba(255,230,180,0.5)';
    for (let i = 0; i < 40; i++) { const y = r() * SH, len = 30 + r() * 90, x = SW - ((t * (300 + r() * 300) + r() * 600) % (SW + len * 2)); g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.moveTo(0, 128); g.lineTo(SW, 108); g.lineTo(SW, 168); g.lineTo(0, 188); g.fill();   // a dark band for the name
    const slide = Math.min(1, (t - 1.3) / 0.4), ease = 1 - (1 - slide) ** 3, ih = 150, iw = ih * img.width / img.height;
    const ix = SW + 20 - ease * (SW + 20 - (SW * 0.62 - iw / 2)), iy = 8;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 10;
    g.drawImage(t < 2.2 ? silhouette(img) : img, ix, iy, iw, ih); g.restore();           // black until the reveal
    if (t >= 2.2 && t < 2.45) { g.fillStyle = `rgba(255,255,255,${1 - (t - 2.2) / 0.25})`; g.fillRect(0, 0, SW, SH); }
    if (t > 2.4) {                                                                    // the name slams in from the left
      const k = Math.min(1, (t - 2.4) / 0.18), nx = -120 + k * (SW * 0.4 + 120), sc = 1.8 - 0.8 * k;
      g.save(); g.translate(nx, 150); g.scale(sc, sc); g.transform(1, 0, -slant, 1, 0, 0);
      g.font = `${boss.name.length > 12 ? 26 : 30}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
      g.fillStyle = '#7a0000'; g.fillText(boss.name, 3, 3); g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText(boss.name, 0, 0);
      const gold = g.createLinearGradient(0, -24, 0, 2); gold.addColorStop(0, '#fff6a0'); gold.addColorStop(1, '#ffb000'); g.fillStyle = gold; g.fillText(boss.name, 0, 0);
      g.restore();
    }
    if (t > 2.75) outlined(g, 'ENTERS THE ARENA!', SW * 0.4, 172, '#fff', `bold 11px Impact, ${JANK.num}`);
    if (t > 3.0 && t < 3.5) {                                                         // a shine sweeps over the name
      const sx = (t - 3.0) / 0.5 * (SW + 80) - 40, sh = g.createLinearGradient(sx - 20, 0, sx + 20, 0);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(0, 120, SW, 60);
    }
    if (boss.final && t > 2.6) {                                                      // WhatsApp Horse's notification
      const ny = Math.min(6, -30 + (t - 2.6) * 200);
      g.fillStyle = '#f2f2f2'; g.beginPath(); g.roundRect(20, ny, 190, 24, 5); g.fill();
      g.fillStyle = '#25d366'; g.beginPath(); g.arc(33, ny + 12, 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `bold 8px ${JANK.num}`; g.textAlign = 'center'; g.fillText('W', 33, ny + 15);
      g.textAlign = 'left'; g.fillStyle = '#111'; g.font = 'bold 7px Arial, sans-serif'; g.fillText('WhatsApp Horse', 45, ny + 10);
      g.fillStyle = '#444'; g.font = '6.5px Arial, sans-serif'; g.fillText('added you to the group "THE FINAL EVIL"', 45, ny + 19);
    }
    if (t < 1.6) { g.fillStyle = `rgba(255,255,255,${1 - (t - 1.3) / 0.3})`; g.fillRect(0, 0, SW, SH); }   // the white flash between
  }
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
  const sh = (P.shake || 0) * 7, sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;   // screen shake: the 3D view jolts inside its frame
  g.save(); g.beginPath(); g.rect(VX, VY, W, VH); g.clip(); g.fillStyle = '#000'; g.fillRect(VX, VY, W, VH);
  g.imageSmoothingEnabled = false; g.drawImage(view, VX + sx, VY + sy, W, VH); // only the 3D view is chunky
  if (P.flashCall > 0) { g.fillStyle = `rgba(37,211,102,${P.flashCall * 1.2})`; g.fillRect(VX, VY, W, VH); }   // the call's green shockwave flash
  g.restore();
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
  const dcd = Math.max(0, P.dashCd || 0);                          // the Q jump: ready, or how long until it is
  outlined(g, dcd > 0 ? `Q JUMP ${Math.ceil(dcd)}` : 'Q JUMP READY', VX + 4, VY + VH - 17, dcd > 0 ? '#999' : '#7cff5c', `7px ${JANK.num}`, 'left');
  if (P.boost > 0) outlined(g, `SPEED ${Math.ceil(P.boost)}`, VX + 4, VY + VH - 26, '#ff9a1a', `7px ${JANK.num}`, 'left');   // a Celsius running
  else if (P.celsius) { g.drawImage(IMG.celsius, VX + 4, VY + VH - 40, 7, 7 * IMG.celsius.height / IMG.celsius.width); outlined(g, 'C DRINK', VX + 13, VY + VH - 26, '#fff', `7px ${JANK.num}`, 'left'); }
  if (P.bottles) {                                                 // Fireball bottles held: the bottle slot lights up with a count
    g.strokeStyle = Math.floor(now * 3) % 2 ? '#ff6a00' : '#e8b820'; g.lineWidth = 1.5; g.strokeRect(297.5, 96.5, 23, 25);
    outlined(g, 'x' + P.bottles, 318, 119, '#ff6a00', `8px ${JANK.num}`, 'right'); outlined(g, 'F', 302, 104, '#fff', `6px ${JANK.num}`, 'left');
  }
  for (const [x, y, ph] of EYES) {                                 // eyes in the dark, pulsing and blinking
    if ((now * 0.35 + ph) % 1 > 0.93) continue;
    const a = 0.55 + 0.45 * Math.sin(now * 1.7 + ph * 2);
    const glow = g.createRadialGradient(x, y, 0, x, y, 6); glow.addColorStop(0, `rgba(255,40,0,${a})`); glow.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = glow; g.fillRect(x - 7, y - 6, 14, 12);
    g.fillStyle = `rgba(255,230,60,${a})`; g.beginPath(); g.ellipse(x - 2.6, y, 1.5, 0.9, 0, 0, 7); g.ellipse(x + 2.6, y, 1.5, 0.9, 0, 0, 7); g.fill();
  }
  bossIntro(g, clock());                                           // a boss's entrance covers the whole screen, so it goes on top of everything
}


// The between-levels map: a crappy texture mash of the real level maps. Each level's layout is drawn top-down,
// cell by cell, out of its own wall and floor textures, then slapped down rotated and overlapping on a collage of
// chopped-up textures, with glitched strips shifted sideways. Red marker scribbles on top cross out the levels you've
// cleared and circle the next one; click it to go there. game.js shows it (mode 'map') when you walk out of an exit.
const PLACES = [{ x: 52, y: 126, label: 'THE FARM' }, { x: 124, y: 80, label: 'THE FOREST' }, { x: 196, y: 112, label: 'THE CITY' }];
const MASH_S = 3;                                 // the mash is drawn at 3 pixels per logical unit, then shown pixelated
let MASH = null, mapNoAt = -99, mapMouse = null, mapAt = 0;   // mapAt: when the map came up (game.js sets it)

// The fire-lettered LEVEL CLEAR (assets/ui/level_clear.gif) has a solid white background, so its frames are decoded here,
// the white is cut out of each, and the animation is played on the canvas. Browsers without ImageDecoder get one still frame.
let LEVEL_CLEAR = null;                           // { frames: [canvas], ends: [seconds each frame ends], total }
(async () => {
  const cutWhite = c => {
    const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const m = Math.min(d[i], d[i + 1], d[i + 2]); if (m > 200) d[i + 3] = Math.max(0, Math.round(255 * (245 - m) / 45)); }
    g.putImageData(im, 0, 0); return c;
  };
  const canvasOf = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0); return c; };
  const path = 'assets/ui/level_clear.gif';
  try {
    const dec = new ImageDecoder({ data: await fetch(path).then(r => r.arrayBuffer()), type: 'image/gif' });
    await dec.tracks.ready;
    const frames = [], ends = []; let t = 0;
    for (let i = 0; i < dec.tracks.selectedTrack.frameCount; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      frames.push(cutWhite(canvasOf(image, image.displayWidth, image.displayHeight)));
      t += Math.max(0.02, (image.duration || 100000) / 1e6); ends.push(t); image.close();
    }
    LEVEL_CLEAR = { frames, ends, total: t };
  } catch {
    const img = new Image(); img.src = path; await img.decode();
    LEVEL_CLEAR = { frames: [cutWhite(canvasOf(img, img.naturalWidth, img.naturalHeight))], ends: [1], total: 1 };
  }
})();
addEventListener('mousemove', e => { if (mode === 'map') mapMouse = toLogical(e); });
function toLogical(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * SW, y: (e.clientY - r.top) / r.height * SH }; }
const mapHit = (pt, i) => pt && Math.hypot(pt.x - VX - PLACES[i].x, pt.y - VY - PLACES[i].y) < 30;
function mapClick(e) { // true: the next place was clicked
  if (mapHit(toLogical(e), levelNo + 1)) { cv.style.cursor = ''; return true; }
  mapNoAt = clock(); return false;
}

function levelPicture(l, cell) { // one level's map, top-down, every cell a scrap of its real texture
  const rows = l.map, h = rows.length, w = rows[0].length, c = document.createElement('canvas');
  c.width = w * cell; c.height = h * cell; const g = c.getContext('2d');
  const floor = p => IMG[(p || 'assets/textures/ground/burned_ground_01.jpg').split('|')[0]];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const wall = l.walls?.[ch] || SOLID[ch], tex = ch === 'X' ? IMG.exit : wall ? IMG[wall] : floor(l.floors?.[ch] || l.floor);
    if (!tex) return;
    const sw = Math.max(4, tex.width / 8);       // each cell shows an eighth of the texture, so you can still tell what it is
    g.drawImage(tex, (x * sw) % (tex.width - sw), (y * sw) % (tex.height - sw), sw, sw, x * cell, y * cell, cell, cell);
    if (wall) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x * cell, y * cell + cell - 1, cell, 1); } // a crude shadow so walls read as walls
  }));
  return c;
}

function buildMash() {
  let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; // the same mess every time
  const c = document.createElement('canvas'); c.width = W * MASH_S; c.height = VH * MASH_S; const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const texs = [...new Set(LEVELS.flatMap(l => [l.floor, ...Object.values(l.floors || {}), ...Object.values(l.walls || {})]).filter(Boolean))].map(p => IMG[p.includes('windows') ? p : p.split('|')[0]]).filter(Boolean);
  g.fillStyle = '#1a0a06'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 170; i++) {                 // a collage of torn-off texture scraps
    const t = texs[Math.floor(r() * texs.length)], sz = 25 + r() * 110, sw = 16 + r() * 48;
    g.save(); g.translate(r() * c.width, r() * c.height); g.rotate((r() - 0.5) * 0.8);
    g.drawImage(t, r() * (t.width - sw), r() * (t.height - sw), sw, sw, -sz / 2, -sz / 2, sz, sz * (0.6 + r() * 0.8)); g.restore();
  }
  g.fillStyle = 'rgba(25,0,0,0.55)'; g.fillRect(0, 0, c.width, c.height);   // knocked back so the level maps stand out
  const fits = [0.95, 0.95, 0.74];
  LEVELS.forEach((l, i) => {                      // the three level maps, slapped down crooked and overlapping
    if (!PLACES[i]) return;
    const pic = levelPicture(l, 2), k = fits[i] * 1.5, pw = pic.width * k, ph = pic.height * k;
    g.save(); g.translate(PLACES[i].x * MASH_S, PLACES[i].y * MASH_S); g.rotate([-0.13, 0.08, -0.06][i]);
    if (i === 0) { g.fillStyle = '#c4b68e'; g.fillRect(-pw / 2 - 8, -ph / 2 - 8, pw + 16, ph + 30); }       // the farm: a polaroid
    else g.fillStyle = 'rgba(0,0,0,0.6)', g.fillRect(-pw / 2 + 7, -ph / 2 + 7, pw, ph);                  // the rest: a drop shadow
    g.drawImage(pic, -pw / 2, -ph / 2, pw, ph);
    if (i === 1) { g.setLineDash([10, 6]); g.strokeStyle = '#7a1a0a'; g.lineWidth = 3; g.strokeRect(-pw / 2, -ph / 2, pw, ph); g.setLineDash([]); } // the forest: dashed rust
    if (i === 2) { g.strokeStyle = '#d8ccaa'; g.lineWidth = 2; g.strokeRect(-pw / 2 - 3, -ph / 2 - 3, pw + 6, ph + 6); }                       // the city: bone
    if (i === 0) { g.fillStyle = 'rgba(170,150,105,0.7)'; g.save(); g.rotate(0.5); g.fillRect(-20, -ph / 2 - 30, 60, 16); g.restore(); }    // sellotape on the polaroid
    g.restore();
  });
  for (let i = 0; i < 16; i++) {                  // glitch: strips of the picture shoved sideways
    const y = r() * c.height, h = 3 + r() * 14, dx = (r() - 0.5) * 60;
    g.drawImage(c, 0, y, c.width, h, dx, y, c.width, h);
  }
  const small = document.createElement('canvas'); small.width = c.width / 2; small.height = c.height / 2;   // then crushed to half size,
  small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);                                     // so it's blocky when shown
  return small;
}

function drawMapScreen(g, now) { // everything on top of the mash, in as many clashing styles as possible: it's meant to look bad
  if (!MASH) MASH = buildMash();
  let seed = Math.floor(now * 5) * 977 + 1;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, w = (v, a = 1.2) => v + (r() - 0.5) * a; // boiling marker lines
  const X = x => VX + x, Y = y => VY + y;
  const scrawl = (pts, color, width = 1.2, alpha = 1) => {
    g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, w(X(x)), w(Y(y)))); g.stroke(); g.globalAlpha = 1;
  };
  // text with every bad option: o = { font, fill, stroke, lw, align, sx, sy, rot, skew, shadow: [dx, dy, color], box: color, under }
  const txt = (s, x, y, o) => {
    g.save(); g.translate(X(x), Y(y)); g.rotate(o.rot || 0); g.transform(1, 0, o.skew || 0, 1, 0, 0); g.scale(o.sx || 1, o.sy || 1);
    g.font = o.font; g.textAlign = o.align || 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter';
    const tw = g.measureText(s).width, left = o.align === 'left' ? 0 : o.align === 'right' ? -tw : -tw / 2, size = parseFloat(o.font.match(/(\d+(\.\d+)?)px/)[1]);
    if (o.box) { g.fillStyle = o.box; g.fillRect(left - 2, -size, tw + 4, size * 1.3); }
    if (o.shadow) { g.fillStyle = o.shadow[2]; g.fillText(s, o.shadow[0], o.shadow[1]); }
    if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.lw || 2; g.strokeText(s, 0, 0); }
    g.fillStyle = o.fill; g.fillText(s, 0, 0);
    if (o.under) { g.fillRect(left, 1.5, tw, 1); }
    g.restore();
  };
  g.save(); g.beginPath(); g.rect(VX, VY, W, VH); g.clip();
  g.imageSmoothingEnabled = false; g.drawImage(MASH, VX, VY, W, VH); g.imageSmoothingEnabled = true;

  // the fire-lettered LEVEL CLEAR (cut out and animated above), with blood dripping out from under its letters
  const RAINBOW = ['#ff1a00', '#9a0000', '#ff6a00', '#c81000', '#e8d8b0', '#ff2a10', '#8a0000']; // fire, blood and bone
  const ooze = Math.min(1, (now - mapAt) / 3);
  for (const [x, len] of [[14, 9], [27, 5], [41, 12], [58, 7], [79, 10], [96, 6], [112, 13], [129, 8], [147, 11]]) {
    const dl = len * (0.3 + 0.7 * ooze), dx = X(x); g.fillStyle = '#7a0000'; g.fillRect(dx, Y(20), 1.4, dl);
    g.beginPath(); g.arc(dx + 0.7, Y(20 + dl), 1.2, 0, 7); g.fill();
  }
  if (LEVEL_CLEAR) {
    const L = LEVEL_CLEAR, t = now % L.total, f = L.frames[Math.max(0, L.ends.findIndex(e => t < e))], lw = 146;
    g.drawImage(f, X(5), Y(5), lw, lw * f.height / f.width);
  }

  // the stats: one is a green terminal, the other is pink italic with a yellow shadow that's too far away
  txt(`HORSES_SLAYED=${P.kills}/${P.total}`, W - 4, 13, { font: '7px "Courier New", monospace', fill: '#ff2a1a', box: '#000', align: 'right' });
  txt(`Evil Tokens: ${tokens}`, W - 6, 26, { font: 'italic 8px "Times New Roman", serif', fill: '#ff5a00', shadow: [2.5, 2, '#4a0000'], align: 'right' });

  // the three labels, each like a different person made it
  const [farm, forest, city] = PLACES;
  txt('THE FARM', farm.x - 4, farm.y + 36, { font: '11px Impact, sans-serif', fill: '#e8d8b0', stroke: '#5a0000', lw: 2.5, sx: 0.8, sy: 1.6, rot: 0.05 });
  txt('the forest', forest.x + 6, forest.y + 34, { font: '9px Papyrus, fantasy', fill: '#8fae3a', shadow: [1, 1, '#000'], rot: -0.04 });
  txt('The City', city.x, city.y + 38, { font: 'bold 9px "Times New Roman", serif', fill: '#8a0000', under: true, box: '#bdb6a6' });

  // cleared levels, each scribbled out in a different pen
  const PENS = [
    p => { for (let k = 0; k < 2; k++) { scrawl([[p.x - 22, p.y - 20], [p.x + 22, p.y + 18]], '#ff1010', 3); scrawl([[p.x + 22, p.y - 20], [p.x - 22, p.y + 18]], '#ff1010', 3); } },   // red marker X
    p => { let s3 = 5; const r3 = () => (s3 = (s3 * 16807) % 2147483647) / 2147483647; const pts = [];                                                             // black charcoal scribble
      for (let k = 0; k < 40; k++) pts.push([p.x - 24 + r3() * 48, p.y - 18 + r3() * 36]); scrawl(pts, '#111', 0.8); },
    p => { scrawl([[p.x - 26, p.y], [p.x + 26, p.y]], '#9a0000', 9, 0.6); txt('DONE', p.x, p.y + 4, { font: 'bold 12px "Comic Sans MS", cursive', fill: '#000', rot: -0.2 }); },  // blood smear + DONE
  ];
  for (let i = 0; i <= levelNo; i++) PENS[i % PENS.length](PLACES[i]);
  const here = PLACES[levelNo];
  txt('you are here', here.x - 10, here.y - 28, { font: '6px "Courier New", monospace', fill: '#000', box: '#c9b98a', rot: -0.1 });
  scrawl([[here.x - 6, here.y - 25], [here.x - 2, here.y - 14]], '#000', 1);

  // the next level: a highlighter circle, a starburst sticker, and WordArt CLICK HERE with an arrow
  const nx = PLACES[levelNo + 1], hover = mapHit(mapMouse, levelNo + 1);
  if (Math.floor(now * 3) % 2 === 0 || hover) {
    const ring = []; for (let k = 0; k <= 26; k++) { const a = k / 24 * Math.PI * 2 - 0.4; ring.push([nx.x + Math.cos(a) * (32 + k * 0.2), nx.y + Math.sin(a) * 27]); }
    scrawl(ring, '#8a0000', hover ? 9 : 7, 0.6); scrawl(ring, hover ? '#ff7a00' : '#ff1010', 1.5);
  }
  const sx0 = nx.x - 30, sy0 = nx.y - 22, spin = now * 0.6;                       // starburst sticker
  g.fillStyle = '#120000'; g.strokeStyle = '#ff0000'; g.lineWidth = 1; g.beginPath();
  for (let k = 0; k < 24; k++) { const a = spin + k / 24 * Math.PI * 2, rr = k % 2 ? 9 : 15; g.lineTo(X(sx0 + Math.cos(a) * rr), Y(sy0 + Math.sin(a) * rr)); }
  g.closePath(); g.fill(); g.stroke();
  txt('NEW', sx0, sy0 - 1, { font: 'bold 7px "Comic Sans MS", cursive', fill: '#ff0000', rot: -0.3 });
  txt('LEVEL!!', sx0, sy0 + 5, { font: 'bold 5px "Comic Sans MS", cursive', fill: '#ff0000', rot: -0.3 });
  const bob = Math.abs(Math.sin(now * 5)) * 5, ax = nx.x + 26, ay = nx.y - 30 - bob;
  for (const [col, lw] of [['#000', 4], ['#e8d8b0', 2]]) { scrawl([[ax + 14, ay - 10], [ax, ay]], col, lw); scrawl([[ax + 6, ay - 1], [ax, ay], [ax + 2, ay - 6]], col, lw); }
  const cx0 = Math.min(W - 32, ax + 18), cy0 = ay - 13, grad = g.createLinearGradient(X(cx0 - 25), 0, X(cx0 + 25), 0);
  RAINBOW.forEach((c, i) => grad.addColorStop(i / (RAINBOW.length - 1), c));
  for (let k = 4; k > 0; k--) txt('CLICK HERE', cx0 + k * 0.6, cy0 + k * 0.6, { font: '10px Impact, sans-serif', fill: '#3a0000', skew: -0.35, sy: 1.3 });
  txt('CLICK HERE', cx0, cy0, { font: '10px Impact, sans-serif', fill: grad, stroke: '#000', lw: 1, skew: -0.35, sy: 1.3 });
  cv.style.cursor = hover ? 'pointer' : 'default';

  const label = nx.label.toLowerCase();
  if (now - mapNoAt < 1.4) txt(`NO!!! CLICK ${nx.label}.`, W / 2 + (r() - 0.5) * 5, VH - 9, { font: '13px Impact, sans-serif', fill: '#ff0000', box: '#000', rot: (r() - 0.5) * 0.1 });
  else txt(`click ${label} to go there`, W / 2 + 8, VH - 9, { font: '7px "Comic Sans MS", cursive', fill: '#7a0000', box: '#2a2a2a', rot: 0.02 });
  g.restore();
}

// The win screen: full screen, no HUD. YOU ESCAPED slams in over the evil sky while fireworks go off and dead horses (and the
// odd WhatsApp Horse) rain down; the run's stats count up one by one, a rank gets stamped on, then the credits roll.
// game.js shows it (mode 'win') when you walk out of the last exit; a click after 3 seconds plays again.
let winFx = { at: -1, sparks: [], fallers: [], nextBurst: 0, nextFall: 0, ticked: 0 };
const WIN_CREDITS = ['STARRING', '', 'MORTY SHAPIRO', 'the horse slayer', '', 'GABE', 'himself', '', 'WHATSAPP HORSE', 'the final evil', '',
  'CRYING HORSE', 'the first boss', '', 'SITTING HORSE', 'the second boss', '', 'THE MAN IN THE SKY', 'watching, always', '', 'FIRE HORSES, MINI HORSES, GREEN HORSES', 'themselves', '',
  'THE SEAT IBIZA', 'totem of undying', '', 'MUSIC', 'synthesised by a computer in a browser', '', 'NO HORSES WERE HARMED', '(that is a lie)', '', '', 'THANKS FOR PLAYING'];
function winRank() {
  if (RUN.deaths === 0) return ['S', 'HORSE GOD'];
  if (RUN.deaths <= 2) return ['A', 'HORSE NIGHTMARE'];
  if (RUN.deaths <= 5) return ['B', 'DECENT SLAYER'];
  return ['C', 'HORSE FOOD'];
}
function winScreen(g, now) {
  const t = now - winAt;
  if (winFx.at !== winAt) winFx = { at: winAt, sparks: [], fallers: [], nextBurst: 0.3, nextFall: 0, ticked: 0, last: t };
  const dt = Math.min(0.05, Math.max(0, t - winFx.last)); winFx.last = t;
  // the evil sky, stretched across the whole screen, burning redder
  ctx = viewCtx; ctx.imageSmoothingEnabled = false; drawSky(VH); ctx = screenCtx;
  g.imageSmoothingEnabled = false; g.drawImage(view, 0, 0, SW, SH); g.imageSmoothingEnabled = true;
  const dusk = g.createLinearGradient(0, 0, 0, SH); dusk.addColorStop(0, 'rgba(20,0,0,0.55)'); dusk.addColorStop(1, 'rgba(120,10,0,0.55)');
  g.fillStyle = dusk; g.fillRect(0, 0, SW, SH);

  // dead horses (and sometimes WhatsApp Horse) falling out of the sky, tumbling
  winFx.nextFall -= dt;
  if (winFx.nextFall <= 0) { winFx.nextFall = 0.18; winFx.fallers.push({ x: Math.random() * SW, y: -20, vy: 35 + Math.random() * 45, r: Math.random() * 6, vr: (Math.random() - 0.5) * 5, wa: Math.random() < 0.12, s: 0.7 + Math.random() * 0.6 }); }
  const sh = SPRITE_SHEETS.horse, da = sh.animations.death, df = da.frames - 1;
  winFx.fallers = winFx.fallers.filter(f => (f.y += f.vy * dt, f.r += f.vr * dt, f.y < SH + 30));
  for (const f of winFx.fallers) {
    g.save(); g.translate(f.x, f.y); g.rotate(f.r); g.globalAlpha = 0.85;
    if (f.wa) g.drawImage(IMG.whatsapp, -14 * f.s, -13 * f.s, 28 * f.s, 26 * f.s);
    else g.drawImage(IMG.sheet_horse, df * sh.frameWidth, da.row * sh.frameHeight, sh.frameWidth, sh.frameHeight, -16 * f.s, -12 * f.s, 32 * f.s, 24 * f.s);
    g.restore();
  }

  // fireworks: fire, gold, blood and WhatsApp green
  winFx.nextBurst -= dt;
  if (winFx.nextBurst <= 0) {
    winFx.nextBurst = 0.35 + Math.random() * 0.5;
    const bx = 30 + Math.random() * (SW - 60), by = 20 + Math.random() * 80, col = ['#ff3a10', '#ffb020', '#ffe680', '#c00000', '#25d366'][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, sp = 25 + Math.random() * 55; winFx.sparks.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9 + Math.random() * 0.6, age: 0, col }); }
    if (t < 30) sfx('boom', 0.22);
  }
  winFx.sparks = winFx.sparks.filter(p => (p.age += dt) < p.life);
  for (const p of winFx.sparks) {
    p.vy += 40 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
    g.globalAlpha = 1 - p.age / p.life; g.fillStyle = p.col; g.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6);
  }
  g.globalAlpha = 1;

  // YOU ESCAPED: slams down from huge, the screen jolts
  const slam = Math.min(1, t / 0.35), s = 3 - 2 * slam, jolt = t < 0.6 ? (Math.random() - 0.5) * 6 * (1 - t / 0.6) : 0;
  g.save(); g.translate(SW / 2 + jolt, 42 + jolt); g.scale(s, s);
  const fire = g.createLinearGradient(0, -26, 0, 2); fire.addColorStop(0, '#fff27a'); fire.addColorStop(0.5, '#ff8a10'); fire.addColorStop(1, '#c00000'); // in the text's own space
  g.font = '34px Impact, "Arial Black", sans-serif'; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText('YOU ESCAPED', 0, 0); g.fillStyle = fire; g.fillText('YOU ESCAPED', 0, 0); g.restore();
  if (t > 0.7) {
    g.save(); g.globalAlpha = Math.min(1, (t - 0.7) * 3); g.shadowColor = '#ffd34a'; g.shadowBlur = 8;
    outlined(g, 'MORTY THE HORSE SLAYER', SW / 2, 58, '#ffd34a', `bold 11px "Times New Roman", serif`);
    outlined(g, `on ${DIFFS[DIFF].label}`, SW / 2, 66, DIFF === 'extreme' ? '#ff3a2a' : '#ffe9a0', `bold 7px Impact, ${JANK.num}`); g.restore();
  }

  // the stats count up one line at a time, then fade out for the credits
  const statsOut = Math.max(0, Math.min(1, (t - 9) / 0.8));
  if (t > 1.4 && statsOut < 1) {
    const m = Math.floor(RUN.time / 60), sec = Math.floor(RUN.time % 60);
    const lines = [['HORSES SLAYED', RUN.kills, v => String(v)], ['BOSSES KILLED', RUN.bosses, v => `${v} / 3`], ['EVIL TOKENS', tokens, v => `${v} / ${LEVELS.length}`],
      ['DEATHS', RUN.deaths, v => String(v)], ['SUDO SAVES USED', RUN.sudo.length, v => String(v)], ['TIME', Math.round(RUN.time), v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`]];
    g.save(); g.globalAlpha = 1 - statsOut;
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(SW / 2 - 78, 68, 156, 94); g.strokeStyle = '#ffd34a'; g.lineWidth = 0.8; g.strokeRect(SW / 2 - 78, 68, 156, 94);
    lines.forEach(([label, val, fmt], i) => {
      const lt = t - 1.4 - i * 0.55; if (lt < 0) return;
      if (winFx.ticked <= i) { winFx.ticked = i + 1; sfx('pickup'); }
      const shown = Math.round(val * Math.min(1, lt / 0.6));
      outlined(g, label, SW / 2 - 70, 84 + i * 14, '#fff', `9px ${JANK.num}`, 'left');
      outlined(g, fmt(shown), SW / 2 + 70, 84 + i * 14, '#ff8a10', `10px Impact, ${JANK.num}`, 'right');
    });
    if (t > 4.4) {                                                        // the rank, stamped on crooked
      const [letter, title] = winRank(), st = Math.min(1, (t - 4.4) / 0.2), ss = 2.2 - 1.2 * st;
      if (winFx.ticked < 7) { winFx.ticked = 7; sfx('boom', 0.5); }
      g.save(); g.translate(SW / 2 + 92, 120); g.rotate(-0.25); g.scale(ss, ss); g.globalAlpha = (1 - statsOut) * st;
      g.strokeStyle = '#e00000'; g.lineWidth = 2; g.strokeRect(-30, -22, 60, 40);
      g.fillStyle = '#e00000'; g.font = '26px Impact, sans-serif'; g.textAlign = 'center'; g.fillText(letter, 0, 6);
      g.font = `6px ${JANK.num}`; g.fillText(title, 0, 15); g.restore();
    }
    g.restore();
  }

  // the credits roll up the middle, over and over
  if (t > 9.4) {
    const ct = t - 9.4, lh = 11, total = WIN_CREDITS.length * lh + 120, off = (ct * 14) % total;
    g.save(); g.beginPath(); g.rect(0, 66, SW, 108); g.clip();
    WIN_CREDITS.forEach((line, i) => {
      const y = 180 + i * lh - off; if (y < 60 || y > 185) return;
      const big = line === line.toUpperCase() && line !== '';
      outlined(g, line, SW / 2, y, big ? '#ffd34a' : '#e8d8b0', big ? `bold 9px "Times New Roman", serif` : `italic 7px "Times New Roman", serif`);
    });
    g.restore();
  }

  if (t > 3 && Math.floor(t * 2) % 2) outlined(g, 'CLICK TO PLAY AGAIN', SW / 2, 190, '#fff', `9px ${JANK.num}`);
}
