// GABE's cutscene, when the level 2 boss dies: a divine light breaks through and turns the sky clear and blue, GABE comes
// down slowly from the heavens and talks Animal Crossing style (babbling blips as the words type out; click for the next
// line; he bobs while he speaks), flies back up, and then GABES shotgun is shown spinning in a glow before it's yours.
// game.js calls Gabe.start(); while it runs the game is in mode 'gabe' (frozen, playing the 'heaven' track in music.js).
const Gabe = (() => {
  const LINES = [
    'Hello child, my name is GABE.',
    'My great soldier, you have done well.',
    'Here is a gift to help defeat the final great evil that will come.',
    'Make sure to use your ammo sparingly and be careful.',
    'GABE out.',
  ];
  const LIGHT = 2.6, DESCEND = 4.6, ASCEND = 2.2, FLASH = 0.7;   // seconds for each part
  const CPS = 30;                                                 // letters typed per second

  const pic = new Image(); pic.src = 'assets/sprites/gabe.png';
  let root, cv2, g, box, textEl, more, title, takeIt, snap;
  let state = 'off', t0 = 0, line = 0, shown = 0, lineAt = 0, units = [], endAt = 0, blipAt = 0;
  const now = () => performance.now() / 1000;
  const clouds = Array.from({ length: 11 }, (_, i) => ({ x: (i * 0.37) % 1, y: 0.08 + ((i * 0.53) % 1) * 0.62, s: 0.07 + ((i * 0.29) % 1) * 0.09, v: 0.008 + ((i * 0.17) % 1) * 0.012 }));

  function build() {
    root = document.createElement('div'); root.id = 'gabe';
    root.innerHTML = `<canvas></canvas>
      <div class="box"><img class="tag" src="assets/ui/gabe_name.png" alt="GABE"><div class="text"></div><div class="more">&#9660;</div></div>
      <img class="title" src="assets/ui/gabes_shotgun.png" alt="GABES Shotgun Acquired"><div class="take">click to take it</div>`;
    document.getElementById('screen').appendChild(root);
    cv2 = root.querySelector('canvas'); g = cv2.getContext('2d');
    box = root.querySelector('.box'); textEl = root.querySelector('.text'); more = root.querySelector('.more');
    title = root.querySelector('.title'); takeIt = root.querySelector('.take');
    root.addEventListener('mousedown', e => { e.stopPropagation(); click(); });
    addEventListener('keydown', e => { if (state !== 'off' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); click(); } });
  }

  // the words as units to type out: single letters, and his name as the gold GABE image
  function unitsOf(s) {
    const out = [];
    s.split(/(GABE)/).forEach(part => { if (part === 'GABE') out.push({ name: true }); else for (const ch of part) out.push({ ch }); });
    return out;
  }
  function showText() {
    textEl.innerHTML = units.slice(0, shown).map(u => u.name ? '<img class="nm" src="assets/ui/gabe_name.png" alt="GABE">' : u.ch === ' ' ? ' ' : u.ch.replace(/[<>&]/g, '')).join('');
    more.style.visibility = shown >= units.length && Math.floor(now() * 2.5) % 2 ? 'visible' : 'hidden';
  }
  function sayLine(i) { line = i; units = unitsOf(LINES[i]); shown = 0; lineAt = now(); box.classList.add('on'); }

  // Animal Crossing style babble: a short pitched blip per letter, vowels brighter
  function blip(ch) {
    if (!AC || AC.state !== 'running') return;
    const t = AC.currentTime, c = ch.toLowerCase(), vowel = 'aeiou'.includes(c), code = c.charCodeAt(0);
    const o = AC.createOscillator(), f = AC.createBiquadFilter(), gn = AC.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(150 + (code % 9) * 14 + (vowel ? 40 : 0), t); o.frequency.exponentialRampToValueAtTime(130 + (code % 5) * 12, t + 0.06);
    f.type = 'bandpass'; f.frequency.value = vowel ? 1500 : 900 + (code % 6) * 120; f.Q.value = 2.5;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.16, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    o.connect(f); f.connect(gn); gn.connect(AC.destination); o.start(t); o.stop(t + 0.08);
  }
  function chime() {                                // his name rings like a bell
    if (!AC || AC.state !== 'running') return;
    const t = AC.currentTime;
    [880, 1318.5, 1760].forEach((fq, i) => {
      const o = AC.createOscillator(), gn = AC.createGain(); o.type = 'sine'; o.frequency.value = fq;
      gn.gain.setValueAtTime(0.0001, t + i * 0.06); gn.gain.exponentialRampToValueAtTime(0.12, t + i * 0.06 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.9);
      o.connect(gn); gn.connect(AC.destination); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 1);
    });
  }

  function click() {
    if (state === 'talk') {
      if (shown < units.length) { shown = units.length; return; }          // finish the sentence
      if (line + 1 < LINES.length) sayLine(line + 1);
      else { state = 'ascend'; t0 = now(); box.classList.remove('on'); }
    } else if (state === 'gun' && now() - t0 > 1.2) finish();
  }

  function finish() {
    state = 'off'; root.style.display = 'none'; title.classList.remove('on'); takeIt.classList.remove('on');
    P.hasShotgun = true; P.weapon = 'shotgun'; P.ammo = Math.max(P.ammo, 25); P.heaven = true; P.glow = 0.4;   // the sky stays blue for the rest of the level
    sfx('pickup'); say('GABES SHOTGUN - 1/2 SWAP GUNS', 3);
    mode = 'play';
    try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {}
  }

  function start() {
    if (!root) build();
    snap = document.createElement('canvas'); snap.width = cv.width; snap.height = cv.height; snap.getContext('2d').drawImage(cv, 0, 0); // the game as it was
    mode = 'gabe'; keys.mouse = false; document.exitPointerLock?.();
    root.style.display = 'block'; state = 'light'; t0 = now(); line = 0;
    requestAnimationFrame(tick);
  }

  function sky(W, H, t) {                            // clear blue heaven, drifting clouds, slow god rays
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#2f7fe0'); grad.addColorStop(0.6, '#8cc8ff'); grad.addColorStop(1, '#e6f6ff');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, -H * 0.15); g.rotate(t * 0.05);
    for (let i = 0; i < 14; i++) { g.rotate(Math.PI * 2 / 14); g.fillStyle = 'rgba(255,255,230,0.13)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-W * 0.09, H * 1.6); g.lineTo(W * 0.09, H * 1.6); g.fill(); }
    g.restore();
    for (const c of clouds) {
      const x = ((c.x + t * c.v) % 1.3 - 0.15) * W, y = c.y * H, s = c.s * W;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [dx, dy, k] of [[0, 0, 1], [0.8, 0.1, 0.8], [-0.8, 0.12, 0.75], [0.35, -0.35, 0.7], [-0.3, -0.3, 0.65]]) { g.beginPath(); g.ellipse(x + dx * s, y + dy * s, s * k, s * k * 0.62, 0, 0, 7); g.fill(); }
    }
  }
  function drawGabe(W, H, y, t, talking) {          // halo, glow, and the man himself, bobbing while he talks
    const h = H * 0.62, w = h * (pic.width / pic.height || 1.1), x = W / 2;
    const halo = g.createRadialGradient(x, y + h * 0.3, 0, x, y + h * 0.3, h * 0.85); halo.addColorStop(0, 'rgba(255,250,200,0.95)'); halo.addColorStop(0.45, 'rgba(255,230,120,0.45)'); halo.addColorStop(1, 'rgba(255,230,120,0)');
    g.fillStyle = halo; g.fillRect(x - h, y - h * 0.6, h * 2, h * 2);
    g.strokeStyle = 'rgba(255,215,60,0.95)'; g.lineWidth = H * 0.012; g.beginPath(); g.ellipse(x, y + h * 0.02, w * 0.22, h * 0.05, 0, 0, 7); g.stroke();   // a halo ring over his curls
    const bob = talking ? Math.sin(t * 15) : 0, sq = 1 + bob * 0.025;
    g.save(); g.translate(x, y + h); g.rotate(bob * 0.025); g.scale(1 / sq, sq);
    g.shadowColor = 'rgba(255,240,170,0.9)'; g.shadowBlur = H * 0.04;
    if (pic.complete && pic.naturalWidth) g.drawImage(pic, -w / 2, -h - Math.abs(bob) * H * 0.01, w, h);
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.97)';         // he stands in his own cloud, which hides where the photo stops
    for (const [dx, dy, k] of [[0, 0, 1], [-0.42, 0.04, 0.8], [0.42, 0.04, 0.8], [-0.2, -0.07, 0.7], [0.22, -0.07, 0.72], [-0.62, 0.1, 0.55], [0.62, 0.1, 0.55]]) {
      g.beginPath(); g.ellipse(x + dx * w + Math.sin(t * 1.5 + dx * 5) * w * 0.01, y + h * (0.98 + dy), w * 0.3 * k, h * 0.13 * k, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 16; i++) {                  // sparkles around him
      const a = t * 0.8 + i * 0.39, rr = h * (0.45 + 0.12 * Math.sin(t * 2 + i)), sx = x + Math.cos(a) * rr, sy = y + h * 0.45 + Math.sin(a) * rr * 0.7;
      g.fillStyle = `rgba(255,255,210,${0.5 + 0.5 * Math.sin(t * 6 + i)})`; g.fillRect(sx - 1.5, sy - 1.5, 3, 3);
    }
  }
  function shotgun(W, H, t) {                       // GABES shotgun: spinning on the spot in a pulsing holy glow
    const bg = g.createRadialGradient(W / 2, H * 0.58, 0, W / 2, H * 0.58, W * 0.7); bg.addColorStop(0, '#3b2a06'); bg.addColorStop(1, '#0a0614');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, H * 0.58); g.rotate(t * 0.3);
    for (let i = 0; i < 18; i++) { g.rotate(Math.PI * 2 / 18); g.fillStyle = 'rgba(255,210,80,0.12)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-W * 0.05, W); g.lineTo(W * 0.05, W); g.fill(); }
    g.restore();
    const pulse = 0.75 + 0.25 * Math.sin(t * 4), glow = g.createRadialGradient(W / 2, H * 0.58, 0, W / 2, H * 0.58, H * 0.42 * pulse);
    glow.addColorStop(0, 'rgba(255,245,190,0.95)'); glow.addColorStop(0.5, 'rgba(255,200,60,0.4)'); glow.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const spin = Math.cos(t * 2.2);
    g.save(); g.translate(W / 2, H * 0.6 + Math.sin(t * 2) * H * 0.015); g.rotate(-0.12); g.scale(Math.abs(spin) < 0.06 ? 0.06 * Math.sign(spin || 1) : spin, 1);
    g.shadowColor = '#ffe680'; g.shadowBlur = H * 0.05; sideShotgun(W * 0.62);
    g.restore();
  }
  function sideShotgun(L) {                         // the game only has a first-person gun sprite, so the holy one is drawn side-on here
    const wood = g.createLinearGradient(0, -0.05 * L, 0, 0.1 * L); wood.addColorStop(0, '#a8642a'); wood.addColorStop(1, '#4a2510');
    const steel = g.createLinearGradient(0, -0.05 * L, 0, 0.05 * L); steel.addColorStop(0, '#9aa0a8'); steel.addColorStop(0.5, '#3a3e44'); steel.addColorStop(1, '#16181c');
    const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, x * L, y * L)); g.closePath(); g.fill(); };
    poly([[-0.14, -0.035], [-0.5, -0.012], [-0.52, 0.02], [-0.5, 0.095], [-0.44, 0.095], [-0.14, 0.045]], wood);   // stock
    g.fillStyle = steel; g.fillRect(-0.02 * L, -0.034 * L, 0.52 * L, 0.026 * L); g.fillRect(-0.02 * L, -0.006 * L, 0.5 * L, 0.022 * L); // two barrels
    g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(0.5 * L, -0.021 * L, 0.011 * L, 0, 7); g.arc(0.48 * L, 0.005 * L, 0.009 * L, 0, 7); g.fill();
    poly([[0.12, 0.012], [0.33, 0.012], [0.34, 0.04], [0.11, 0.04]], wood);                                           // pump
    g.strokeStyle = '#3a1c0a'; g.lineWidth = 0.004 * L; for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo((0.14 + k * 0.026) * L, 0.016 * L); g.lineTo((0.14 + k * 0.026) * L, 0.037 * L); g.stroke(); }
    poly([[-0.16, -0.045], [0, -0.04], [0, 0.04], [-0.16, 0.05]], steel);                                              // receiver
    g.strokeStyle = '#ffd34a'; g.lineWidth = 0.006 * L; g.strokeRect(-0.15 * L, -0.032 * L, 0.13 * L, 0.06 * L);      // gold trim
    g.strokeStyle = '#222'; g.lineWidth = 0.008 * L; g.beginPath(); g.arc(-0.09 * L, 0.06 * L, 0.03 * L, 0.1, Math.PI - 0.1); g.stroke(); // trigger guard
    g.fillStyle = '#ffd34a'; g.font = `bold ${0.045 * L}px "Times New Roman", serif`; g.textAlign = 'center'; g.fillText('GABE', -0.32 * L, 0.05 * L); // engraved
  }

  function tick() {
    if (state === 'off') return;
    const dpr = devicePixelRatio || 1, cw = Math.round(root.clientWidth * dpr), chh = Math.round(root.clientHeight * dpr);
    if (cw && (cv2.width !== cw || cv2.height !== chh)) { cv2.width = cw; cv2.height = chh; }   // follows the window size
    const W = cv2.width, H = cv2.height, t = now() - t0, T = now();
    if (!W || !H) { requestAnimationFrame(tick); return; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    if (state === 'light') {                         // the game, a beam breaking through, white-out, then the clear blue sky
      const p = t / LIGHT;
      if (p < 0.8) {
        if (snap.width) g.drawImage(snap, 0, 0, W, H);
        const bw = W * (0.04 + 0.5 * p * p);
        const beam = g.createLinearGradient(0, 0, 0, H); beam.addColorStop(0, `rgba(255,255,255,${Math.min(1, p * 1.6)})`); beam.addColorStop(1, `rgba(255,250,210,${0.5 * p})`);
        g.fillStyle = beam; g.beginPath(); g.moveTo(W / 2 - bw * 0.3, 0); g.lineTo(W / 2 + bw * 0.3, 0); g.lineTo(W / 2 + bw, H); g.lineTo(W / 2 - bw, H); g.fill();
        g.fillStyle = `rgba(255,255,255,${Math.max(0, (p - 0.5) / 0.3)})`; g.fillRect(0, 0, W, H);
      } else { sky(W, H, T); g.fillStyle = `rgba(255,255,255,${1 - (p - 0.8) / 0.2})`; g.fillRect(0, 0, W, H); }
      if (t > LIGHT) { state = 'descend'; t0 = now(); }
    } else if (state === 'descend' || state === 'talk') {
      sky(W, H, T);
      const p = state === 'descend' ? Math.min(1, t / DESCEND) : 1, ease = 1 - (1 - p) * (1 - p) * (1 - p);
      const y = -H * 0.75 + ease * H * 0.83 + Math.sin(T * 1.3) * H * 0.008;
      const talking = state === 'talk' && shown < units.length;
      drawGabe(W, H, y, T, talking);
      if (state === 'descend' && t > DESCEND + 0.4) { state = 'talk'; sayLine(0); }
      if (state === 'talk') {
        const want = Math.min(units.length, Math.floor((now() - lineAt) * CPS));
        while (shown < want) { const u = units[shown++]; if (u.name) chime(); else if (/[a-z]/i.test(u.ch) && now() - blipAt > 0.045) { blipAt = now(); blip(u.ch); } }
        showText();
      }
    } else if (state === 'ascend') {                // up he goes, faster and faster, then a flash
      sky(W, H, T);
      const p = t / ASCEND, y = H * 0.08 - p * p * H * 1.1;
      drawGabe(W, H, y, T, false);
      if (p > 0.75) { g.fillStyle = `rgba(255,255,255,${(p - 0.75) / 0.25})`; g.fillRect(0, 0, W, H); }
      if (t > ASCEND) { state = 'gun'; t0 = now(); title.classList.add('on'); }
    } else if (state === 'gun') {
      shotgun(W, H, t);
      if (t < FLASH) { g.fillStyle = `rgba(255,255,255,${1 - t / FLASH})`; g.fillRect(0, 0, W, H); }
      takeIt.classList.toggle('on', t > 1.2);
    }
    requestAnimationFrame(tick);
  }

  return { start };
})();
