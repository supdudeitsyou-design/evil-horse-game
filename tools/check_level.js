// Sanity check for level.js: rectangular, sealed border, one start, and every item, horse and the exit reachable.
// Run: node tools/check_level.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ctx = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "level.js"), "utf8") + ";this.LEVEL=LEVEL", ctx);
const L = ctx.LEVEL, H = L.length, W = L[0].length, SOLID = "#%&XBH";
L.forEach((r, y) => assert.strictEqual(r.length, W, `row ${y} is ${r.length} wide, expected ${W}`));
for (let x = 0; x < W; x++) assert(SOLID.includes(L[0][x]) && SOLID.includes(L[H - 1][x]), `hole in top/bottom border at x=${x}`);
for (let y = 0; y < H; y++) assert(SOLID.includes(L[y][0]) && SOLID.includes(L[y][W - 1]), `hole in side border at y=${y}`);
const starts = []; L.forEach((r, y) => [...r].forEach((c, x) => c === "P" && starts.push([x, y])));
assert.strictEqual(starts.length, 1, "need exactly one P");
const seen = new Set([starts[0].join()]), queue = [starts[0]];
let exitReached = false;
while (queue.length) {
  const [x, y] = queue.shift();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy, c = L[ny][nx];
    if (c === "X") exitReached = true;
    if (SOLID.includes(c) || seen.has(nx + "," + ny)) continue;
    seen.add(nx + "," + ny); queue.push([nx, ny]);
  }
}
assert(exitReached, "exit X is not reachable from P");
L.forEach((r, y) => [...r].forEach((c, x) => { if ("hf+a".includes(c)) assert(seen.has(x + "," + y), `'${c}' at ${x},${y} is walled off`); }));
console.log(`level ok: ${W}x${H}, exit reachable, ${[...L.join("")].filter(c => "hf".includes(c)).length} horses`);
