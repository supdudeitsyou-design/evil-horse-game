"""Builds the three maps (a farm, a forest, a city) and writes level.js. Run: python tools/make_levels.py then node tools/check_level.js
Re-running overwrites level.js, so hand edits to level.js are lost. Layouts are drawn with a few shapes; trees, horses and pickups are
scattered with a fixed seed, and any pocket the player could never walk into is filled in, so every horse can be reached.
Each level has two layers: `map` (walls, things) and `floorMap` (which floor texture each cell shows: roads, sidewalks, paths)."""
import json, os, random
from collections import deque

ROOT = os.path.join(os.path.dirname(__file__), "..")
SOLID = set("#%&XBHGSWTEYKNLnokcuFjvq")   # props (Y tree, L streetlight, n bin, o bale, k barrel, c scarecrow, u pumpkin, F campfire, j log, v stump, q mushrooms) block walking
T = lambda kind, name: f"assets/textures/{kind}/{name}.jpg"


class Map:
    def __init__(self, w, h, border="#"):
        self.w, self.h = w, h
        self.g = [[border if x in (0, w - 1) or y in (0, h - 1) else "." for x in range(w)] for y in range(h)]
        self.fl = [["." for x in range(w)] for y in range(h)]   # floor layer
        self.keep = set()                                   # cells scattering must leave open (paths, doors, rooms)

    def set(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h: self.g[y][x] = c

    def floor(self, x, y, w, h, c):
        for j in range(max(0, y), min(self.h, y + h)):
            for i in range(max(0, x), min(self.w, x + w)): self.fl[j][i] = c

    def fill(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w): self.set(i, j, c)

    def box(self, x, y, w, h, c, doors=()):                 # outline; doors are (x, y) cells left open
        for i in range(x, x + w): self.set(i, y, c); self.set(i, y + h - 1, c)
        for j in range(y, y + h): self.set(x, j, c); self.set(x + w - 1, j, c)
        for d in doors: self.set(*d, "."); self.keep.add(d)
        self.keep.update((i, j) for i in range(x + 1, x + w - 1) for j in range(y + 1, y + h - 1))

    def line(self, x0, y0, x1, y1, c, gaps=()):
        for i in range(min(x0, x1), max(x0, x1) + 1):
            for j in range(min(y0, y1), max(y0, y1) + 1):
                if (i, j) in gaps: self.keep.add((i, j))
                else: self.set(i, j, c)

    def _walk(self, pts, r):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(abs(bx - ax), abs(by - ay), 1)
            for k in range(n + 1):
                cx, cy = round(ax + (bx - ax) * k / n), round(ay + (by - ay) * k / n)
                for i in range(cx - r, cx + r + 1):
                    for j in range(cy - r, cy + r + 1):
                        if 0 < i < self.w - 1 and 0 < j < self.h - 1: yield i, j

    def path(self, pts, r=1, fl=None):                      # walkway: cuts through walls it crosses (not gates/exits), and trees stay off it
        for i, j in self._walk(pts, r):
            self.keep.add((i, j))
            if self.g[j][i] not in "GXP": self.g[j][i] = "."
            if fl: self.fl[j][i] = fl

    def track(self, pts, fl, r=0):                          # floor only: a dirt track painted on the ground, walls untouched
        for i, j in self._walk(pts, r): self.fl[j][i] = fl

    def blobs(self, rnd, c, n, r):                          # patches of a floor texture laid over the plain floor
        for _ in range(n):
            x0, y0 = rnd.randrange(1, self.w - 1), rnd.randrange(1, self.h - 1)
            for j in range(y0 - r, y0 + r + 1):
                for i in range(x0 - r, x0 + r + 1):
                    if 0 < i < self.w - 1 and 0 < j < self.h - 1 and abs(i - x0) + abs(j - y0) <= r + rnd.random() and self.fl[j][i] == ".": self.fl[j][i] = c

    def near(self, x, y, walls): return any(self.g[y + dy][x + dx] in walls for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))

    def scatter(self, rnd, c, density, blob=0):
        for y in range(1, self.h - 1):
            for x in range(1, self.w - 1):
                if self.g[y][x] == "." and (x, y) not in self.keep and rnd.random() < density:
                    for i in range(x - blob, x + blob + 1):
                        for j in range(y - blob, y + blob + 1):
                            if 0 < i < self.w - 1 and 0 < j < self.h - 1 and (i, j) not in self.keep and self.g[j][i] == "." and abs(i - x) + abs(j - y) <= blob + 1:
                                self.g[j][i] = c

    def find(self, c): return [(x, y) for y in range(self.h) for x in range(self.w) if self.g[y][x] == c]

    def reach(self, gate_open):
        start = self.find("P")[0]; seen = {start}; q = deque([start])
        while q:
            x, y = q.popleft()
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                c = self.g[ny][nx]
                if (nx, ny) in seen or (c in SOLID and not (gate_open and c == "G")): continue
                seen.add((nx, ny)); q.append((nx, ny))
        return seen

    def seal_pockets(self, c):                              # open cells nobody can ever walk to become solid
        seen = self.reach(True)
        for y in range(self.h):
            for x in range(self.w):
                if self.g[y][x] not in SOLID and (x, y) not in seen: self.g[y][x] = c

    def place(self, rnd, items, min_from_p, spacing, gate_open=False, where=None):
        p = self.find("P")[0]; outside = self.reach(False)
        cells = [(x, y) for (x, y) in (self.reach(True) if gate_open else outside) if self.g[y][x] == "." and (x - p[0]) ** 2 + (y - p[1]) ** 2 >= min_from_p ** 2
                 and (where is None or where(x, y))]
        rnd.shuffle(cells); used = []
        for c, n in items:
            for _ in range(n):
                for (x, y) in cells:
                    if self.g[y][x] == "." and all((x - a) ** 2 + (y - b) ** 2 >= spacing ** 2 for a, b in used):
                        self.g[y][x] = c; used.append((x, y)); break
                else: raise SystemExit(f"no room for {c}")

    def rows(self): return ["".join(r) for r in self.g]
    def floor_rows(self): return ["".join(r) for r in self.fl]


def farm():
    rnd = random.Random(11); m = Map(60, 46)
    m.set(30, 0, "X"); m.path([(30, 1), (30, 3)])                                     # exit gate in the treeline, north of the barn
    m.box(3, 3, 14, 10, "H", doors=[(6, 12), (16, 8)]); m.line(9, 3, 9, 12, "H", gaps=[(9, 7)])   # farmhouse, two rooms
    m.box(22, 4, 18, 12, "B", doors=[(29, 15), (30, 15), (31, 15), (32, 15), (30, 4), (31, 4)])  # red barn
    for y in (8, 11): m.line(23, y, 28, y, "%"); m.line(33, y, 38, y, "%")             # stalls inside the barn
    m.fill(42, 4, 3, 3, "T"); m.fill(42, 9, 3, 3, "T")                                  # silos
    m.box(47, 3, 10, 7, "W", doors=[(51, 9), (52, 9)])                                  # sheds
    m.box(20, 19, 17, 10, "%", doors=[(28, 19), (20, 24), (36, 23), (28, 28)])           # paddock
    for (x, y) in [(23, 21), (31, 22), (25, 25), (33, 26)]: m.fill(x, y, 2, 1, "&")    # hay stacks
    m.floor(3, 17, 14, 19, "f")                                                         # ploughed soil under the corn
    for y in range(18, 35, 2):                                                          # corn rows, each with two gaps
        gaps = {rnd.randrange(3, 17) for _ in range(2)}
        m.line(3, y, 16, y, "&", gaps=[(g, y) for g in gaps])
    m.line(1, 37, 20, 37, "E", gaps=[(6, 37), (7, 37), (14, 37), (15, 37)])             # hedgerows
    m.line(20, 30, 20, 44, "E", gaps=[(20, 40), (20, 41)])
    m.line(40, 17, 57, 17, "S", gaps=[(45, 17), (46, 17), (52, 17), (53, 17)])         # dry stone walls
    m.line(40, 18, 40, 27, "S", gaps=[(40, 22), (40, 23)])
    m.box(33, 29, 26, 17, "B"); m.fill(33, 35, 1, 3, "G"); m.set(50, 37, "Z")           # the boss barn: 24x15 inside, gate on the west
    m.floor(4, 4, 12, 8, "w"); m.floor(23, 5, 16, 10, "d"); m.floor(48, 4, 8, 5, "w"); m.floor(34, 30, 24, 15, "d")   # plank floors indoors, mud in the barns
    for pts in ([(3, 42), (10, 40), (21, 40), (28, 36), (28, 29)], [(28, 18), (30, 16), (30, 1)], [(6, 13), (6, 15), (18, 16), (29, 16)],
                [(36, 23), (41, 22), (45, 18), (51, 10)], [(28, 36), (32, 36)]):
        m.track(pts, "d", r=1)                                                          # muddy farm tracks between the buildings
    m.set(3, 42, "P")
    m.blobs(rnd, "g", 16, 2)                                                            # lusher grass in patches
    m.place(rnd, [("Y", 30)], 6, 3, where=lambda x, y: min(x, y, m.w - 1 - x, m.h - 1 - y) <= 3 and m.fl[y][x] == ".")   # trees round the edge of the farm
    m.place(rnd, [("c", 3)], 6, 5, where=lambda x, y: m.fl[y][x] == "f" and y % 2 == 1)  # scarecrows in the corn
    m.place(rnd, [("u", 8)], 3, 1, where=lambda x, y: 3 <= x <= 16 and 13 <= y <= 16 and m.fl[y][x] != "d")   # pumpkin patch by the farmhouse
    m.place(rnd, [("k", 10)], 4, 2, where=lambda x, y: m.near(x, y, "BWT") and m.fl[y][x] != "d")            # barrels against the barn, silos and sheds
    m.place(rnd, [("o", 9)], 4, 4)                                                      # round hay bales lying about
    m.place(rnd, [("h", 30), ("f", 14)], 10, 3); m.place(rnd, [("b", 40), ("+", 10), ("I", 1)], 3, 2)
    return {"name": "THE EVIL HORSE FARM", "floor": T("farm", "sparse_grass"),
            "floors": {"d": T("farm", "muddy_tracks"), "f": T("farm", "raked_dirt"), "w": "assets/textures/barn/old_planks_02.jpg", "g": T("forest", "leafy_grass")},
            "heights": {"#": 2.4, "X": 2.4, "H": 1.6, "B": 2, "G": 2, "T": 3.2, "W": 1.3, "S": 0.6, "%": 0.7, "&": 0.9, "E": 0.8},
            "walls": {"#": "assets/textures/bark/bark_brown_02.jpg", "%": T("farm", "weathered_planks"), "&": T("farm", "reed_roof_04"),
                      "B": T("farm", "rusty_corrugated_iron"), "H": T("farm", "whitewashed_brick") + "|windows", "S": T("farm", "stacked_stone_wall"),
                      "W": "assets/textures/barn/old_planks_02.jpg", "T": T("farm", "red_plaster_weathered"), "E": T("farm", "forest_leaves_02")},
            "map": m.rows(), "floorMap": m.floor_rows()}


def forest():
    rnd = random.Random(23); m = Map(60, 52)
    m.set(59, 20, "X"); m.set(3, 3, "P")
    m.box(8, 10, 10, 8, "B", doors=[(12, 17), (17, 13)])                                # log cabin
    m.box(31, 5, 13, 11, "H")                                                           # ruined chapel: knock holes in it
    for (x, y) in [(31 + i, 5) for i in range(13)] + [(31 + i, 15) for i in range(13)] + [(31, 5 + j) for j in range(11)] + [(43, 5 + j) for j in range(11)]:
        if rnd.random() < 0.35: m.set(x, y, "."); m.keep.add((x, y))
    m.box(8, 36, 44, 12, "H"); m.fill(28, 36, 4, 1, "G"); m.set(30, 43, "Z")            # the stone circle: 42x10 inside, gate in the top wall
    m.floor(9, 37, 42, 10, "g"); m.floor(32, 6, 11, 9, "g")                             # grass inside the stone circle and the chapel
    m.path([(3, 3), (12, 6), (12, 18), (24, 22), (31, 10), (44, 10), (50, 20), (58, 20)], fl="d")  # the trail: start, cabin, chapel, exit
    m.path([(24, 22), (24, 30), (30, 34), (30, 35)], fl="d")                            # side trail down to the stone circle gate
    m.path([(12, 18), (6, 28), (16, 33)], fl="d"); m.path([(50, 20), (52, 31), (40, 33)], fl="d")
    for (x, y) in [(15, 20), (37, 11)]: m.set(x, y, "F"); m.keep.update((x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1))   # campfires by the cabin and in the chapel
    m.blobs(rnd, "l", 14, 2); m.blobs(rnd, "g", 8, 2)                                  # patches of fallen leaves and grass
    for _ in range(9):                                                                  # boulders
        x, y = rnd.randrange(3, 55), rnd.randrange(3, 33)
        for (i, j) in [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)]:
            if (i, j) not in m.keep and m.g[j][i] == ".": m.set(i, j, "%")
    m.scatter(rnd, "T", 0.012, blob=1)                                                  # thickets
    m.scatter(rnd, "Y", 0.15)                                                           # trees: 2D sprites that face you, standing still
    for y in range(48, 51):
        for x in range(1, 59): m.set(x, y, "#")                                         # deep woods behind the circle
    m.seal_pockets("#")
    off_trail = lambda x, y: m.fl[y][x] != "d"
    m.place(rnd, [("j", 10), ("v", 14)], 4, 3, where=off_trail)                         # fallen logs and stumps
    m.place(rnd, [("q", 30)], 3, 2, where=off_trail)                                    # toadstools
    m.place(rnd, [("h", 16), ("f", 10), ("m", 8)], 10, 3); m.place(rnd, [("b", 36), ("+", 9), ("I", 1)], 3, 2)
    return {"name": "THE DARK FOREST", "floor": T("forest", "forest_floor"),
            "floors": {"d": T("forest", "mud_forest"), "g": T("forest", "leafy_grass"), "l": T("farm", "forest_leaves_02")},
            "heights": {"#": 2.6, "X": 2.6, "H": 2.2, "G": 2.2, "B": 1.5, "T": 1, "%": 0.8, "&": 2},
            "walls": {"#": T("forest", "pine_bark"), "&": T("forest", "moss_wood"), "T": T("forest", "forest_leaves_03"), "%": T("forest", "mossy_rock"),
                      "B": T("forest", "wood_trunk_wall") + "|windows", "H": T("forest", "mossy_stone_wall")},
            "map": m.rows(), "floorMap": m.floor_rows()}


def city():
    rnd = random.Random(37); m = Map(58, 92)
    m.box(8, 0, 42, 43, "H"); m.fill(27, 42, 4, 1, "G"); m.set(28, 10, "Z")             # the factory floor: 40x41 inside, gate on the street
    m.floor(9, 1, 40, 41, "r")
    for (x, y) in [(16, 12), (40, 12), (16, 30), (40, 30)]: m.fill(x, y, 2, 2, "H")     # pillars to dodge behind
    m.fill(1, 1, 7, 42, "N"); m.fill(50, 1, 7, 42, "W")                                 # towers either side of the factory
    streets_y, streets_x = [(43, 46), (58, 61), (73, 76), (88, 91)], [(1, 4), (18, 21), (36, 39), (54, 57)]
    # roads: asphalt, a dashed centre line, zebra crossings where streets meet; everything else is sidewalk paving
    for a, b in streets_y:
        m.keep.update((x, y) for x in range(1, 57) for y in range(a, b)); m.floor(1, a, 56, b - a, "r"); m.floor(1, a + 1, 56, 1, "-")
    for a, b in streets_x:
        m.keep.update((x, y) for x in range(a, b) for y in range(43, 91)); m.floor(a, 43, b - a, 48, "r"); m.floor(a + 1, 43, 1, 48, "|")
    for ya, yb in streets_y:
        for xa, xb in streets_x:
            m.floor(xa, ya, xb - xa, yb - ya, "r")                                      # junction
            for cx in (xa - 1, xb): m.floor(cx, ya, 1, yb - ya, "z")                    # crossing over the east-west street
            for cy in (ya - 1, yb):
                if 43 <= cy <= 90: m.floor(xa, cy, xb - xa, 1, "Z")                     # crossing over the north-south street
    blocks = [(x0, y0, x1 - x0, y1 - y0) for (_, x0), (x1, _) in zip(streets_x, streets_x[1:]) for (_, y0), (y1, _) in zip(streets_y, streets_y[1:])]
    kinds = ["B", "W", "S", "K", "B", "S", "T", "N", "K"]                               # facade per block: brick flats, glass towers, office grids...
    lamps = []
    for n, (x, y, w, h) in enumerate(blocks):
        for (lx, ly) in [(x, y), (x + w - 1, y), (x, y + h - 1), (x + w - 1, y + h - 1), (x + w // 4, y), (x + 3 * w // 4, y), (x + w // 4, y + h - 1), (x + 3 * w // 4, y + h - 1)]:
            lamps.append((lx, ly))                                                      # streetlights on the sidewalk corners and along the kerb
        if n in (1, 7):                                                                 # a plaza and a container yard
            m.floor(x, y, w, h, "p" if n == 1 else "r")
            for _ in range(5 if n == 1 else 7):
                cx, cy = rnd.randrange(x + 2, x + w - 4), rnd.randrange(y + 2, y + h - 3)
                m.fill(cx, cy, 3 if rnd.random() < 0.5 else 1, 1 if rnd.random() < 0.5 else 2, "&")
            continue
        bx, by, bw, bh = x + 1, y + 1, w - 2, h - 2                                    # the building, with a sidewalk ring around it
        m.fill(bx, by, bw, bh, kinds[n])
        if n % 2 == 0:                                                                  # a shop: hollow, shutters on the street side, a door
            m.fill(bx + 1, by + 1, bw - 2, bh - 2, "."); m.keep.update((i, j) for i in range(bx + 1, bx + bw - 1) for j in range(by + 1, by + bh - 1))
            m.line(bx + 2, by + bh - 1, bx + bw - 3, by + bh - 1, "%"); m.set(bx + bw // 2, by + bh - 1, "."); m.set(bx, by + bh // 2, ".")
            m.floor(bx + 1, by + 1, bw - 2, bh - 2, "t")
        else:                                                                           # an alley straight through
            ax = bx + bw // 2; m.fill(ax, by, 1, bh, "."); m.keep.update((ax, j) for j in range(by, by + bh)); m.floor(ax, by, 1, bh, "r")
    for i in range(10, 49, 6): lamps.append((i, 43))                                    # lights along the factory front
    for (lx, ly) in lamps:
        if m.g[ly][lx] == "." and (lx, ly) not in m.keep or (ly == 43 and m.g[ly][lx] == "."): m.set(lx, ly, "L")
    m.set(57, 59, "X"); m.set(2, 89, "P")
    sidewalk = lambda x, y: m.fl[y][x] == "." and any(m.g[y + dy][x + dx] in "BWSKTN%" for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    m.place(rnd, [("n", 14)], 4, 3, where=sidewalk)                                     # bins against the buildings
    m.place(rnd, [("h", 22), ("f", 14), ("m", 14), ("g", 10)], 10, 3); m.place(rnd, [("a", 16), ("b", 32), ("+", 15), ("I", 1)], 3, 2)
    F = lambda name: T("city", name)
    return {"name": "THE CITY", "floor": F("concrete_pavers"),
            "floors": {"r": F("asphalt_02"), "-": F("asphalt_02") + "|lineX", "|": F("asphalt_02") + "|lineY", "z": F("asphalt_02") + "|zebraY",
                       "Z": F("asphalt_02") + "|zebraX", "p": F("cobblestone_square"), "t": "assets/textures/barn/old_planks_02.jpg"},
            "heights": {"#": 3, "X": 3, "H": 3, "G": 3, "B": 4, "W": 7, "S": 4, "K": 6, "T": 5, "N": 8, "%": 3, "&": 1.2},   # skyscrapers: a wall of 7 is seven floors
            "tile": {"B": 2, "W": 3, "S": 4, "K": 4, "T": 3, "N": 3},                     # facades span several cells so their windows are a sensible size
            "walls": {"#": F("concrete_wall_008"), "H": F("factory_brick"), "%": F("rusty_metal_shutter"), "&": F("container_side"),
                      "B": F("Facade018A"), "W": F("Facade017"), "S": F("Facade012"), "K": F("Facade013"), "T": F("Facade016"), "N": F("Facade009")},
            "map": m.rows(), "floorMap": m.floor_rows()}


HEAD = """// Three levels: a farm, a forest and a city. Built by tools/make_levels.py (re-running it overwrites this file).
// Kill every horse to get the Evil Token; use it on the boss gate to wake him in his own arena; kill him to unlock the exit.
// Solid: # outer wall  % & B H S W T E K N walls (each level's `walls` gives their textures)   G boss gate   X exit (locked until the boss is dead)
// Props (sprites that block walking): Y tree   L streetlight   n wheelie bin   o hay bale   k barrel   c scarecrow   u pumpkin   F campfire   j log   v stump   q mushrooms
// Z boss spawn   P player start   h horse   f fire horse   m blue mini horse   g green horse   + oil can (health)   a shotgun shells   b pistol bullets   I Seat Ibiza (totem)
// floorMap: one char per cell picking a floor texture from `floors` ('.' = the level's `floor`)
"""

if __name__ == "__main__":
    levels = [farm(), forest(), city()]
    rows = lambda key, l: f", {key}: [\n" + ",\n".join(f'    "{r}"' for r in l[key]) + "\n  ]"
    body = ",\n".join("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in l.items() if k not in ("map", "floorMap")) + rows("map", l) + rows("floorMap", l) + " }" for l in levels)
    solid = f"var SOLID_CHARS = {json.dumps(''.join(sorted(SOLID)))};   // walls and props: the one list the game and tools/check_level.js read\n"
    open(os.path.join(ROOT, "level.js"), "w").write(HEAD + solid + "var LEVELS = [\n" + body + "\n];\n")
    for l in levels: print(l["name"], len(l["map"][0]), "x", len(l["map"]))
