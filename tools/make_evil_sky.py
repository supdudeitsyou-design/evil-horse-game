"""Evil sky: a hell-red wrap-around sky texture with storm clouds and the user-supplied face as a blood-red sun.
The game shows only rows 0.2-0.5 of the sky (the horizon is at 0.5) and stretches them, so the face is drawn tall and narrow to look round.
Run: python tools/make_evil_sky.py   -> assets/textures/sky/evil_sky.png (1024x512, wraps left-right)"""
import json, math, os, random
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = os.path.join(os.path.dirname(__file__), "..")
W, H = 1024, 512
HORIZON, TOP = int(H * 0.5), int(H * 0.2)          # visible band
SUN_X, SUN_Y = 46, 150                              # centre of the face; x = 0 is east, where the player starts looking
FACE_W, FACE_H = 50, 112                            # stretched to a ~62 px circle on screen (see the module note)
random.seed(666)

def wrap_paste(base, layer, x, y, mask=None):
    for dx in (-W, 0, W): base.paste(layer, (x + dx, y), mask)

def gradient():
    base = Image.new("RGB", (W, H), (12, 0, 6)); d = ImageDraw.Draw(base)
    for y in range(H):
        t = max(0.0, min(1.0, (y - TOP) / (HORIZON - TOP)))
        c = (int(18 + 190 * t ** 1.8), int(0 + 38 * t ** 2.4), int(8 + 6 * t))     # black-crimson overhead to a burning horizon
        d.line([(0, y), (W, y)], fill=c)
    return base

def clouds(base):
    # drawn on a canvas 3 sky-widths wide and cropped from the middle, so blurring never meets an edge (the sky wraps)
    layer = Image.new("RGBA", (3 * W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    for _ in range(230):
        x, y = random.randint(0, W), random.randint(TOP - 20, HORIZON - 6)
        w, h = random.randint(50, 190), random.randint(8, 30); dark = random.randint(110, 210); lit = random.randint(25, 70)
        for k in range(3):
            cx = x + k * W
            d.ellipse((cx - w, y - h, cx + w, y + h), fill=(8, 0, 4, dark))
            d.ellipse((cx - w * .9, y + h * .3, cx + w * .8, y + h * 1.1), fill=(200, 35, 0, lit))   # red-lit undersides
    layer = layer.filter(ImageFilter.GaussianBlur(4)).crop((W, 0, 2 * W, H))
    base.paste(layer, (0, 0), layer)

def sun(base):
    spokes = [(i * math.tau / 28 + random.random() * 0.1, 0.05 + random.random() * 0.05) for i in range(28)]   # the same rays in every copy
    rays = Image.new("RGBA", (3 * W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(rays)
    fade = Image.new("L", (3 * W, H), 0); fd = ImageDraw.Draw(fade)
    halo = Image.new("RGBA", (3 * W, H), (0, 0, 0, 0)); hd = ImageDraw.Draw(halo)
    for c in (SUN_X, SUN_X + W, SUN_X + 2 * W):                                      # three suns in a 3-wide canvas; the middle third is the sky
        for a, spread in spokes:
            r = 520
            d.polygon([(c, SUN_Y), (c + r * math.cos(a - spread), SUN_Y + r * math.sin(a - spread) * 0.5),
                       (c + r * math.cos(a + spread), SUN_Y + r * math.sin(a + spread) * 0.5)], fill=(255, 70, 10, 70))
        for r in range(420, 0, -10): fd.ellipse((c - r, SUN_Y - r * .5, c + r, SUN_Y + r * .5), fill=max(fade.getpixel((c, SUN_Y)), int(255 * (1 - r / 420) ** 0.8)))
        for r in range(150, 0, -6): hd.ellipse((c - r * 0.5, SUN_Y - r, c + r * 0.5, SUN_Y + r), fill=(255, 40 + (150 - r), 0, int(2 + (150 - r) * 0.55)))
    rays.putalpha(ImageChops.multiply(rays.getchannel("A"), fade.filter(ImageFilter.GaussianBlur(6))))
    glow = Image.alpha_composite(rays.filter(ImageFilter.GaussianBlur(2)), halo.filter(ImageFilter.GaussianBlur(8))).crop((W, 0, 2 * W, H))
    base.alpha_composite(glow)

def face(w=FACE_W, h=FACE_H, eye=(3.9, 2.6), blur=10):
    im = Image.open(os.path.join(ROOT, "tools", "models", "sun-face.jpg")).convert("RGB")
    im = im.crop((430, 1130, 1150, 1850))                                    # hair, eyes, nose, mouth of the low-angle shot
    im = ImageOps.autocontrast(im, cutoff=1); im = ImageEnhance.Contrast(im).enhance(1.35)
    r, g, b = im.split()
    red = Image.merge("RGB", (r.point(lambda v: min(255, int(v * 1.25))), g.point(lambda v: int(v * 0.45)), b.point(lambda v: int(v * 0.3))))
    im = red.resize((w, h), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (w * 4, h * 4), 0); ImageDraw.Draw(mask).ellipse((4, 4, w * 4 - 4, h * 4 - 4), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(blur)).resize((w, h), Image.LANCZOS)
    im.putalpha(mask)
    d = ImageDraw.Draw(im)
    for fx, fy in ((0.325, 0.685), (0.69, 0.665)):                            # measured on the photo: his real eyes, as fractions of the crop
        ex, ey = w * fx, h * fy; hw, hh = eye
        d.ellipse((ex - hw, ey - hh, ex + hw, ey + hh), fill=(255, 235, 60, 255)); d.ellipse((ex - hw / 2, ey - hh * 0.58, ex + hw / 2, ey + hh * 0.58), fill=(255, 20, 0, 255))
    return im

def build():
    sky = gradient(); clouds(sky); sky = sky.convert("RGBA"); sun(sky)
    empty = sky.copy()                                                         # same sky, same red sun glow, but nobody in it (level 3: he has come down)
    f = face(); sky.alpha_composite(f, (SUN_X - FACE_W // 2, SUN_Y - FACE_H // 2))
    empty.convert("RGB").save(os.path.join(ROOT, "assets", "textures", "sky", "evil_sky_empty.png"), optimize=True)
    boss = face(360, 360, eye=(26, 17), blur=6); boss.save(os.path.join(ROOT, "assets", "sprites", "boss_face.png"), optimize=True)
    out = os.path.join(ROOT, "assets", "textures", "sky", "evil_sky.png")
    sky.convert("RGB").save(out, optimize=True); print("sky", sky.size, os.path.getsize(out) // 1024, "KB")
    log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
    who = {"author": "supplied by the user (photo); sky painted by tools/make_evil_sky.py", "source": "supplied by the user in chat",
           "licence": "NOT CC0 - contains a real person's face photo; get that person's OK before publishing"}
    log["assets/textures/sky/evil_sky.png"] = {"title": "Evil sky with the face as a blood-red sun", **who}
    log["tools/models/sun-face.jpg"] = {"title": "Face photo used as the sun and the final boss", **who}
    log["assets/textures/sky/evil_sky_empty.png"] = {"title": "The evil sky without the face (level 3)", **who}
    log["assets/sprites/boss_face.png"] = {"title": "The final boss: the face from the sky, at full size", **who}
    json.dump(log, open(log_path, "w"), indent=1)
    import importlib.util
    spec = importlib.util.spec_from_file_location("ft", os.path.join(ROOT, "tools", "fetch_textures.py"))
    ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()

if __name__ == "__main__":
    build()
