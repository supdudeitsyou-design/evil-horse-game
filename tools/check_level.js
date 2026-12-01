// Sanity check for every level in level.js: rectangular, sealed border, one P / X / Z, and the exit, the boss spawn,
// every horse and every pickup reachable on foot from P. Run: node tools/check_level.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ctx = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "level.js"), "utf8") + ";this.LEVELS=LEVELS;this.SOLID_CHARS=SOLID_CHARS", ctx);
const SOLID = ctx.SOLID_CHARS.replace("G", "");   // G (the boss gate) is checked separately: solid until the token opens it
const KNOWN = ctx.SOLID_CHARS + ".PZhfmg+abI";   // every letter a map may use
ctx.LEVELS.forEach(({ name, map: L }, n) => {
  const H = L.length, W = L[0].length, at = (x, y) => L[y][x];
  L.forEach((r, y) => assert.strictEqual(r.length, W, `${name}: row ${y} is ${r.length} wide, expected ${W}`));
  for (let x = 0; x < W; x++) assert(SOLID.includes(L[0][x]) && SOLID.includes(L[H - 1][x]), `${name}: hole in top/bottom border at x=${x}`);
  for (let y = 0; y < H; y++) assert(SOLID.includes(L[y][0]) && SOLID.includes(L[y][W - 1]), `${name}: hole in side border at y=${y}`);
  const find = c => { const o = []; L.forEach((r, y) => [...r].forEach((ch, x) => ch === c && o.push([x, y]))); return o; };
  L.forEach((r, y) => [...r].forEach((ch, x) => assert(KNOWN.includes(ch), `${name}: unknown letter '${ch}' at ${x},${y}`)));
  for (const c of "PXZ") assert.strictEqual(find(c).length, 1, `${name}: need exactly one '${c}'`);
  assert(find("G").length > 0, `${name}: the boss area needs a gate G`);
  const flood = gateOpen => {
    const start = find("P")[0], seen = new Set([start.join()]), queue = [start]; let exitReached = false;
    while (queue.length) {
      const [x, y] = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const c = at(nx, ny);
        if (c === "X") exitReached = true;
        if (SOLID.includes(c) || (c === "G" && !gateOpen) || seen.has(nx + "," + ny)) continue;
        seen.add(nx + "," + ny); queue.push([nx, ny]);
      }
    }
    return { seen, exitReached };
  };
  const { seen, exitReached } = flood(false), open = flood(true);
  assert(exitReached, `${name}: exit X is not reachable from P`);
  assert(!seen.has(find("Z")[0].join()), `${name}: boss spawn Z is reachable without opening the gate`);
  assert(open.seen.has(find("Z")[0].join()), `${name}: boss spawn Z is not reachable even with the gate open`);
  // horses must be killable without the gate (their death is what makes the token); pickups may sit inside the boss area as a reward
  L.forEach((r, y) => [...r].forEach((c, x) => {
    if ("hfmg".includes(c)) assert(seen.has(x + "," + y), `${name}: horse '${c}' at ${x},${y} is walled off or behind the gate`);
    if ("+ab".includes(c)) assert(open.seen.has(x + "," + y), `${name}: pickup '${c}' at ${x},${y} is unreachable`);
  }));
  const hs = [...L.join("")].filter(c => "hfmg".includes(c)).length;
  console.log(`level ${n + 1} ${name} ok: ${W}x${H}, exit reachable, boss sealed behind the gate, ${hs} horses, ${[...L.join("")].filter(c => c === "a").length} shells, ${[...L.join("")].filter(c => c === "b").length} bullet boxes, ${[...L.join("")].filter(c => c === "+").length} oil cans`);
});
