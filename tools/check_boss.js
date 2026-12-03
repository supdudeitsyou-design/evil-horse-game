// Plays the boss fight on every level without a browser and checks it can't lock you in a room without the boss.
// Loads the real game scripts into a Node vm with a stand-in page (canvas, images and audio that do nothing).
// Run: node tools/check_boss.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ROOT = path.join(__dirname, "..");

// a value that is anything: every property, call and `new` gives back another one
const any = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any(), apply: () => any(), construct: () => any(), set: () => true });
const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx2d = () => new Proxy({}, { get: (_, k) => k === "getImageData" ? (x, y, w, h) => pixels(w, h) : k === "createImageData" ? pixels : any(), set: () => true });
// anything the page touches: real values where the game reads them, `any` for the rest
const loose = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any(), set: (t, k, v) => (t[k] = v, true) });
const canvas = () => loose({ width: 320, height: 200, style: {}, getContext: ctx2d, getBoundingClientRect: () => ({ width: 320, height: 200, left: 0, top: 0 }) });
class Image { set src(v) { this.width = this.height = 64; setTimeout(() => this.onload && this.onload()); } decode() { return Promise.resolve(); } }
const page = {
  document: loose({ getElementById: canvas, createElement: canvas, querySelector: canvas, body: canvas() }),
  Image, Audio: class { cloneNode() { return this; } play() { return Promise.resolve(); } pause() {} }, DOMMatrix: any(), localStorage: { getItem() {}, setItem() {} },
  location: { search: "", hash: "" }, navigator: loose({}), AudioContext: class { constructor() { return any(); } },
  addEventListener() {}, requestAnimationFrame() {}, devicePixelRatio: 1, performance, structuredClone, setTimeout, clearTimeout, setInterval, clearInterval, console, Promise,
};
page.window = page;
const game = vm.createContext(page);
const scripts = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !/intro|gabe/.test(f));   // the page's scripts in its order, minus the two cutscenes
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), game, { filename: f });

// One fight per level. Returns what happened at each step; the asserts below say what must be true.
const fight = `(async () => {
  await loaded;
  const out = [];
  for (let lvl = 0; lvl < LEVELS.length; lvl++) {
    levelNo = lvl; reset(); mode = 'play'; tokenAt = -99; awardToken(); tokenAt = -99; openGate();
    const b = things.find(t => t.kind === 'boss' && !t.minion), inRoom = t => b.room.has(Math.floor(t.x) + ',' + Math.floor(t.y));
    const step = (secs, f) => { for (let i = 0; i < secs * 20; i++) { P.hp = 1e9; update(0.05); f && f(); } };
    const cells = gateCells.flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]).filter(([x, y]) => !blockedBy(x + 0.5, y + 0.5));
    const outside = cells.find(([x, y]) => !b.room.has(x + ',' + y)), inside = cells.find(([x, y]) => b.room.has(x + ',' + y));
    const r = { level: lvl + 1 };
    const g0 = gateCells.find(([x, y]) => Math.abs(x - outside[0]) + Math.abs(y - outside[1]) === 1), ox = outside[0] - g0[0], oy = outside[1] - g0[1];
    let wait = outside; for (let k = 1; k <= 5 && !blockedBy(wait[0] + ox + 0.5, wait[1] + oy + 0.5); k++) wait = [wait[0] + ox, wait[1] + oy];
    P.x = wait[0] + 0.5; P.y = wait[1] + 0.5;                       // gate open, you wait a few steps back from it
    step(20); r.bossStayedIn = inRoom(b);
    const hp = b.hp; hurtHorse(b, b.maxhp * 0.4); r.hurtThroughGate = b.hp !== hp;
    P.x = inside[0] + 0.5; P.y = inside[1] + 0.5; step(0.1);         // walk in: the door slams
    r.doorShut = !!P.gateShut; r.gateSolid = gateCells.every(([x, y]) => map[y][x] === 'G');
    let leftRoom = false; const watch = () => { if (!inRoom(b) || things.some(m => m.minion && m.state !== 'dead' && !inRoom(m))) leftRoom = true; };
    hurtHorse(b, b.maxhp * 0.4); r.stageBreak = b.phase > 0;
    step(1.5, watch); r.hidden = !!b.hidden; r.wave = things.filter(m => m.minion && m.state !== 'dead').length;
    things.forEach(m => { if (m.minion) m.state = 'dead'; }); step(1.5, watch); r.backAfterWave = !b.hidden;   // the stage break runs out, then he returns
    step(5, watch); r.leftRoom = leftRoom;
    b.waves = b.nWaves; b.phase = 0; hurtHorse(b, b.maxhp * 2); r.dead = b.state === 'dead';
    r.doorsOpen = !P.gateShut && gateCells.every(([x, y]) => map[y][x] === '.');
    r.cans = things.filter(t => t.kind === 'celsius').length;
    mode = 'dead'; r.sudoOffered = !!canSudo(); sudoLoad(); mode = 'play';    // the sudo save: back to the door slamming, boss whole
    const b2 = things.find(t => t.kind === 'boss' && !t.minion);
    r.sudoOk = b2.hp === b2.maxhp && b2.state !== 'dead' && P.gateShut && !P.bossDead && gateCells.every(([x, y]) => map[y][x] === 'G') && !canSudo();
    out.push(r);
  }
  mode = 'title';                                                   // so the after-boss cutscene timers do nothing
  return out;
})()`;
vm.runInContext(fight, game).then(results => {
  for (const r of results) {
    const at = `level ${r.level}:`;
    assert(r.bossStayedIn, `${at} the boss walked out through the open gate before you went in`);
    assert(!r.hurtThroughGate, `${at} the boss can be hurt through the open gate (his wave would chase you out)`);
    assert(r.doorShut && r.gateSolid, `${at} the door did not slam shut behind you`);
    assert(r.stageBreak, `${at} no stage break after enough damage`);
    assert(r.hidden && r.wave > 0, `${at} the wave did not come, or the boss did not vanish`);
    assert(r.backAfterWave, `${at} the boss did not come back once the wave was dead`);
    assert(!r.leftRoom, `${at} the boss or a wave horse got outside the room while the door was shut`);
    assert(r.dead && r.doorsOpen, `${at} killing the boss did not open the doors`);
    assert(r.cans === 2, `${at} expected 2 Celsius cans, found ${r.cans}`);
    assert(r.sudoOffered && r.sudoOk, `${at} the sudo save did not put you back at the door slam with the boss whole (or it can be used twice)`);
    console.log(`${at} boss fight ok (wave of ${r.wave}, door shut, boss stayed in his room, doors open when he dies)`);
  }
}).catch(e => { console.error(e.message); process.exit(1); });
