// The opening cutscene, played on boot before the title screen. Morty reads his story over the evil sky,
// then as he laughs the flaming title falls down the screen and lands, with a thud and smoke, exactly where
// the title screen shows it, so the cutscene fades straight into the title. Click or press a key to skip.
// Browsers won't play sound until the page is clicked, so it opens on a "click to begin" prompt.
(() => {
  // the recording starts late and ends with talking that cuts off, so only this window of it is played
  const CLIP = { file: 'assets/audio/intro.mp3', from: 5.15, to: 22.6 };
  // subtitles: [from, to, text, style], in seconds of the recording; "evil" is drawn as the fire-lettered evil.gif
  const LINES = [
    [5.3, 7.6, 'My name is Morty Shapiro.'],
    [8.05, 11.3, "I'm an ex-IDF soldier turned Jewish horse farmer."],
    [11.65, 15.3, 'But due to the evil left, my horses have turned evil.'],
    [15.6, 17.5, 'Using my IDF skills, I have become...'],
    [17.5, 19.5, 'MORTY THE HORSE SLAYER', 'big'],
  ];
  const LAUGH = 19.5;          // the line ends and the laugh starts: the title starts to fall
  const FALL = 0.55;           // seconds to fall
  const OUT = 23.1, FADE = 0.9; // when the cutscene fades into the title screen, and how long that takes

  const screen = document.getElementById('screen');
  const root = document.createElement('div');
  root.id = 'intro';
  root.innerHTML = `<div class="sky"></div><canvas class="smoke"></canvas>
    <img class="drop" src="assets/ui/title.gif" alt=""><div class="sub"></div><div class="prompt">CLICK TO BEGIN</div>`;
  screen.appendChild(root);
  const sky = root.querySelector('.sky'), smokeCv = root.querySelector('.smoke'), sctx = smokeCv.getContext('2d');
  const drop = root.querySelector('.drop'), sub = root.querySelector('.sub'), prompt = root.querySelector('.prompt');
  window.introOn = true;       // game.js hides its own title gif while this runs

  const audioData = fetch(CLIP.file).then(r => r.arrayBuffer()).catch(() => null); // fetched now so the click starts at once
  let state = 'wait', t0 = 0, useAC = false, src = null, lineNo = -1, landed = false, ending = -1, puffs = [];

  const now = () => useAC ? CLIP.from + AC.currentTime - t0 : CLIP.from + performance.now() / 1000 - t0;
  const fire = s => s.replace(/\bevil\b/g, '<img class="evil" src="assets/ui/evil.gif" alt="evil">');

  async function begin() {
    state = 'loading'; prompt.textContent = '...';
    initAudio(); // game.js: makes the shared AudioContext inside this click
    let buf = null;
    try { const data = await audioData; if (data) buf = await AC.decodeAudioData(data); } catch { buf = null; }
    if (buf) {
      src = AC.createBufferSource(); src.buffer = buf;
      const g = AC.createGain(), at = AC.currentTime + 0.05, len = CLIP.to - CLIP.from;
      g.gain.setValueAtTime(1, at + len - 0.3); g.gain.linearRampToValueAtTime(0, at + len); // soften the cut after the laugh
      src.connect(g); g.connect(AC.destination); src.start(at, CLIP.from, len);
      useAC = true; t0 = at;
    } else t0 = performance.now() / 1000;               // no sound: run the pictures on the clock
    state = 'play'; prompt.remove(); sky.classList.add('on');
    requestAnimationFrame(tick);
  }

  function thud() {
    if (!AC) return;
    const t = AC.currentTime, g = AC.createGain(), o = AC.createOscillator();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.8);
    const n = AC.createBufferSource(), nb = AC.createBuffer(1, AC.sampleRate * 0.6, AC.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); // a crunch of dust
    const lp = AC.createBiquadFilter(), ng = AC.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 500; ng.gain.value = 0.9;
    n.buffer = nb; n.connect(lp); lp.connect(ng); ng.connect(AC.destination); n.start(t);
  }

  function land() {
    landed = true; thud();
    const sr = screen.getBoundingClientRect(), r = drop.getBoundingClientRect();
    const x0 = r.left - sr.left, x1 = r.right - sr.left, y = r.bottom - sr.top - r.height * 0.12, w = sr.width;
    for (let i = 0; i < 70; i++) {                     // smoke rolls out sideways from under the title
      const x = x0 + Math.random() * (x1 - x0), side = x < (x0 + x1) / 2 ? -1 : 1;
      puffs.push({ x, y: y + (Math.random() - 0.5) * r.height * 0.15, vx: side * w * (0.05 + Math.random() * 0.22), vy: -w * Math.random() * 0.05,
        r: w * (0.015 + Math.random() * 0.02), grow: w * (0.04 + Math.random() * 0.05), life: 1.4 + Math.random() * 1.6, age: 0,
        shade: 150 + Math.random() * 70 });
    }
  }

  let last = 0;
  function tick(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms;
    const t = now();

    // subtitles
    const i = LINES.findIndex(([a, b]) => t >= a && t < b);
    if (i !== lineNo) {
      lineNo = i; sub.classList.remove('on');           // the old line keeps its look while it fades out
      if (i >= 0) { sub.className = 'sub' + (LINES[i][3] ? ' ' + LINES[i][3] : ''); sub.innerHTML = fire(LINES[i][2]); void sub.offsetWidth; sub.classList.add('on'); }
    }

    // the title falls (speeding up like it's dropped), lands, squashes and settles
    const p = (t - LAUGH) / FALL;
    if (p >= 0) {
      drop.style.visibility = 'visible';
      if (p < 1) drop.style.transform = `translateY(${(p * p - 1) * 170}%)`;
      else {
        if (!landed) land();
        const s = t - LAUGH - FALL, squash = s < 0.35 ? Math.sin(s / 0.35 * Math.PI) * Math.exp(-s * 6) * 0.22 : 0;
        drop.style.transform = `scale(${1 + squash * 0.5}, ${1 - squash})`;
        const shake = s < 0.6 ? (1 - s / 0.6) * screen.clientWidth * 0.012 : 0; // the whole screen jolts
        root.style.transform = shake ? `translate(${(Math.random() - 0.5) * 2 * shake}px, ${(Math.random() - 0.5) * 2 * shake}px)` : '';
      }
    }

    // smoke
    const w = smokeCv.clientWidth, h = smokeCv.clientHeight, dpr = devicePixelRatio || 1;
    if (smokeCv.width !== Math.round(w * dpr)) { smokeCv.width = Math.round(w * dpr); smokeCv.height = Math.round(h * dpr); }
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0); sctx.clearRect(0, 0, w, h);
    puffs = puffs.filter(q => (q.age += dt) < q.life);
    for (const q of puffs) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.12, dt); q.vy -= w * 0.01 * dt; q.r += q.grow * dt * (1 - q.age / q.life);
      const a = 0.45 * (1 - q.age / q.life) * Math.min(1, q.age * 8), c = Math.round(q.shade);
      const grad = sctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r);
      grad.addColorStop(0, `rgba(${c},${c - 8},${c - 16},${a})`); grad.addColorStop(1, `rgba(${c},${c - 8},${c - 16},0)`);
      sctx.fillStyle = grad; sctx.beginPath(); sctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); sctx.fill();
    }

    if (ending < 0 && t >= OUT) finish(FADE);
    if (state !== 'done') requestAnimationFrame(tick);
  }

  function finish(secs) {                               // fade into the title screen, whose gif sits where this one landed
    if (ending >= 0) return;
    ending = secs; window.introOn = false; root.style.pointerEvents = 'none';
    if (t0 && !landed) drop.style.visibility = 'hidden'; // skipped before it fell: don't show it mid-air
    sub.classList.remove('on');
    root.style.transition = `opacity ${secs}s`; root.style.opacity = '0';
    setTimeout(() => { state = 'done'; try { src?.stop(); } catch {} root.remove(); }, secs * 1000 + 50);
  }

  function skip() { try { src?.stop(); } catch {} finish(0.3); }
  root.addEventListener('mousedown', e => { e.stopPropagation(); if (state === 'wait') begin(); else if (state === 'play') skip(); });
  addEventListener('keydown', e => {
    if (state === 'wait' && (e.code === 'Space' || e.code === 'Enter')) begin();
    else if (state === 'play' && ending < 0) skip();
  });
})();
