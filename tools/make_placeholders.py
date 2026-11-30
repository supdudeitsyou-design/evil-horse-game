"""Crappy placeholder sprites cut out of the CC0 textures, until real horse/gun photos are found.
Run: python tools/make_placeholders.py   (writes assets/sprites/*.png and logs them in CREDITS.md)"""
import json, os, random
from PIL import Image, ImageDraw, ImageOps

ROOT = os.path.join(os.path.dirname(__file__), "..")
T = lambda p: os.path.join(ROOT, "assets", "textures", p)
OUT = os.path.join(ROOT, "assets", "sprites")
os.makedirs(OUT, exist_ok=True)
made = {}  # file -> textures it was cut from
random.seed(7)  # same wobble every run

def tex(path, size):
    return Image.open(T(path)).convert("RGB").resize(size, Image.NEAREST)

def cutout(texture, mask):
    img = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    img.paste(texture.resize(mask.size), (0, 0), mask)
    return img

def wobble(pts, amt=1.5):  # hand-drawn look
    return [(x + random.uniform(-amt, amt), y + random.uniform(-amt, amt)) for x, y in pts]

def horse_mask(legs, rear=False, mouth=False):
    """Side-view horse silhouette on a 64x64 mask. legs: 0 or 1 picks the stride."""
    m = Image.new("L", (64, 64), 0); d = ImageDraw.Draw(m)
    d.ellipse((14, 26, 46, 42), fill=255)                       # body
    d.polygon(wobble([(40, 30), (46, 12), (52, 12), (48, 34)]), fill=255)  # neck
    d.polygon(wobble([(44, 10), (58, 14), (60, 20), (54, 22), (46, 18)]), fill=255)  # head
    if mouth: d.polygon([(54, 19), (61, 22), (55, 23)], fill=0)
    d.polygon([(46, 10), (48, 4), (50, 11)], fill=255)          # ear
    d.line([(15, 30), (6, 40), (8, 48)], fill=255, width=3)     # tail
    stride = [(-5, 5), (5, -5)][legs]
    for x, s in ((18, stride[0]), (24, stride[1]), (38, stride[1]), (44, stride[0])):
        d.line([(x, 38), (x + s, 60)], fill=255, width=4)
    if rear: m = m.rotate(25, center=(30, 60), resample=Image.NEAREST)
    return m

def draw_face(img, eye, rear=False):
    d = ImageDraw.Draw(img)
    ex, ey = (50, 8) if rear else (52, 14)
    d.ellipse((ex - 2, ey - 2, ex + 2, ey + 2), fill=eye)
    d.line([(ex - 3, ey - 4), (ex + 3, ey - 2)], fill=(0, 0, 0, 255), width=1)  # angry brow
    return img

def outline(img):
    a = img.getchannel("A").point(lambda v: 255 if v else 0)
    edge = Image.new("RGBA", img.size, (0, 0, 0, 0))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        edge.paste((20, 10, 10, 255), (dx, dy), a)
    edge.alpha_composite(img)
    return edge

def tint(img, rgb, amt):
    over = Image.new("RGBA", img.size, rgb + (0,)); out = Image.blend(img, over, amt)
    out.putalpha(img.getchannel("A")); return out

def save(name, img, sources):
    img.save(os.path.join(OUT, name)); made[name] = sources

def horse_set(prefix, texture_path, eye):
    t = tex(texture_path, (64, 64))
    walk = [outline(draw_face(cutout(t, horse_mask(i)), eye)) for i in (0, 1)]
    for i, w in enumerate(walk): save(f"{prefix}_walk{i}.png", w, [texture_path])
    rearing = draw_face(cutout(t, horse_mask(0, mouth=True)), eye).rotate(25, center=(30, 60), resample=Image.NEAREST)
    save(f"{prefix}_attack.png", outline(rearing), [texture_path])
    save(f"{prefix}_pain.png", tint(walk[0], (255, 0, 0), 0.5), [texture_path])
    dead = walk[1].rotate(-90, expand=False, resample=Image.NEAREST).resize((64, 32)).crop((0, 0, 64, 32))
    corpse = Image.new("RGBA", (64, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(corpse)
    d.ellipse(wobble([(6, 52), (58, 62)], 2), fill=(120, 0, 0, 255))  # blood puddle
    corpse.alpha_composite(ImageOps.mirror(dead).transpose(Image.ROTATE_90).resize((64, 24)), (0, 38))
    save(f"{prefix}_dead.png", corpse, [texture_path])

horse_set("horse", "ground/brown_mud.jpg", (255, 0, 0, 255))
horse_set("firehorse", "ground/burned_ground_01.jpg", (255, 200, 0, 255))

# shotgun: bark stock, grey barrels, skin-blob hand (160x100, sits bottom-centre of a 320x200 screen)
for frame in (0, 1):
    g = Image.new("RGBA", (160, 100), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    if frame:  # muzzle flash
        d.polygon(wobble([(80, 0), (92, 14), (116, 8), (100, 26), (60, 26), (44, 8), (68, 14)], 3), fill=(255, 220, 60, 255))
        d.polygon(wobble([(80, 6), (90, 22), (70, 22)], 2), fill=(255, 255, 200, 255))
    m = Image.new("L", g.size, 0); ImageDraw.Draw(m).polygon(wobble([(52, 62), (108, 62), (124, 100), (36, 100)]), fill=255)
    g.paste(tex("bark/bark_brown_02.jpg", (160, 100)), (0, 0), m)
    d.polygon(wobble([(64, 22), (79, 22), (78, 80), (50, 80)]), fill=(60, 60, 66, 255), outline=(0, 0, 0, 255))
    d.polygon(wobble([(81, 22), (96, 22), (110, 80), (82, 80)]), fill=(80, 80, 88, 255), outline=(0, 0, 0, 255))
    d.ellipse(wobble([(66, 24), (77, 30)], 1), fill=(10, 10, 10, 255)); d.ellipse(wobble([(83, 24), (94, 30)], 1), fill=(10, 10, 10, 255))
    d.ellipse(wobble([(96, 66), (140, 100)], 2), fill=(214, 160, 120, 255), outline=(90, 50, 30, 255))  # hand
    save(f"shotgun{frame}.png", g, ["bark/bark_brown_02.jpg"])

# pickups and projectile, drawn with no texture at all
h = Image.new("RGBA", (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(h)
d.rectangle((4, 10, 28, 30), fill=(235, 235, 225, 255), outline=(0, 0, 0, 255))
d.rectangle((14, 13, 18, 27), fill=(210, 0, 0, 255)); d.rectangle((9, 18, 23, 22), fill=(210, 0, 0, 255))
save("health.png", h, [])
a = Image.new("RGBA", (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(a)
for x in (6, 13, 20):
    d.rectangle((x, 12, x + 5, 26), fill=(190, 20, 20, 255), outline=(0, 0, 0, 255))
    d.rectangle((x, 26, x + 5, 30), fill=(200, 170, 60, 255), outline=(0, 0, 0, 255))
save("ammo.png", a, [])
f = Image.new("RGBA", (24, 24), (0, 0, 0, 0)); d = ImageDraw.Draw(f)
for r, c in ((11, (200, 40, 0, 255)), (8, (255, 140, 0, 255)), (4, (255, 240, 120, 255))):
    d.ellipse(wobble([(12 - r, 12 - r), (12 + r, 12 + r)], 1), fill=c)
save("fireball.png", f, [])

# exit wall: bark with EXIT scrawled on it
e = tex("bark/bark_willow.jpg", (64, 64)).convert("RGBA"); d = ImageDraw.Draw(e)
d.rectangle((6, 20, 58, 42), fill=(30, 30, 30, 255))
d.text((14, 26), "EXIT", fill=(255, 30, 30, 255))
d.text((15, 26), "EXIT", fill=(255, 30, 30, 255))  # fake bold
save("exit_wall.png", e, ["bark/bark_willow.jpg"])

# log in credits.json / CREDITS.md
log_path = os.path.join(ROOT, "assets", "credits.json")
log = json.load(open(log_path))
for name, sources in made.items():
    log[f"assets/sprites/{name}"] = {"title": "PLACEHOLDER " + name, "author": "generated by tools/make_placeholders.py",
                                     "licence": "CC0 1.0", "source": ("made from " + ", ".join(sources)) if sources else "drawn from scratch"}
json.dump(log, open(log_path, "w"), indent=1)
import importlib.util
spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()
print("made", len(made), "sprites")
