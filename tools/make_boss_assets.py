"""User-supplied images -> boss sprite, red 'evil token' and the fire-lettered word EVIL.
  boss:  tools/models/boss-horse.jpg   -> assets/sprites/boss.png       (light studio background removed)
  token: tools/models/pirate-token.webp -> assets/ui/token.png           (cut out of its parchment, recoloured red)
  evil:  assets/ui/title.gif           -> assets/ui/evil.gif            (just the first word, still animated)
Run: python tools/make_boss_assets.py"""
import colorsys, json, math, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), "..")
M = lambda n: os.path.join(ROOT, "tools", "models", n)

def flood_cut(im, bg_ok, seeds):
    """Alpha = 0 for pixels connected to the seeds that bg_ok() accepts. Soft 1px edge."""
    px = im.load(); w, h = im.size
    gone = Image.new("L", im.size, 0); gp = gone.load(); stack = list(seeds)
    while stack:
        x, y = stack.pop()
        if not (0 <= x < w and 0 <= y < h) or gp[x, y] or not bg_ok(px[x, y], x, y): continue
        gp[x, y] = 255
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    keep = gone.point(lambda v: 0 if v else 255).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA"); out.putalpha(keep); return out

def boss():
    im = Image.open(M("boss-horse.jpg")).convert("RGB"); bg = (235, 235, 235)
    seeds = [(0, 0), (im.width - 1, 0), (0, im.height // 2), (im.width - 1, im.height // 2), (im.width // 2, 2)]
    out = flood_cut(im, lambda p, x, y: max(abs(p[i] - bg[i]) for i in range(3)) < 14 + 10 * (x < 8 or x > im.width - 9), seeds)
    out = out.crop(out.getchannel("A").getbbox())
    out = out.resize((round(out.width * 520 / out.height), 520), Image.LANCZOS)
    out.save(os.path.join(ROOT, "assets", "sprites", "boss.png"), optimize=True); print("boss", out.size)

def token():
    im = Image.open(M("pirate-token.webp")).convert("RGB"); cx, cy, R = 510, 290, 268
    # background colour per angle, sampled on a ring just outside the emblem
    samples = {}
    for deg in range(0, 360, 5):
        a = math.radians(deg); x, y = int(cx + (R + 12) * math.cos(a)), int(cy + (R + 12) * math.sin(a))
        samples[deg] = im.getpixel((min(max(x, 0), im.width - 1), min(max(y, 0), im.height - 1)))
    def bg_of(x, y):
        d = int(math.degrees(math.atan2(y - cy, x - cx)) % 360 // 5 * 5); return samples[d]
    def ok(p, x, y):
        r = math.hypot(x - cx, y - cy)
        if r > R + 6: return True                                                    # everything beyond the emblem is background
        b = bg_of(x, y); return sum(abs(p[i] - b[i]) for i in range(3)) < 34         # gaps between ring segments look like the parchment
    seeds = [(cx + int((R + 8) * math.cos(math.radians(d))), cy + int((R + 8) * math.sin(math.radians(d)))) for d in range(0, 360, 6)]
    cut = flood_cut(im, ok, seeds); cut = cut.crop((cx - R - 6, cy - R - 6, cx + R + 7, cy + R + 7))
    # recolour to red: rotate hue from gold (~42 deg) to red, deepen it
    px = cut.load()
    for y in range(cut.height):
        for x in range(cut.width):
            r, g, b, a = px[x, y]
            if not a: continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s > 0.12: h = (h - 0.115) % 1.0; s = min(1, s * 1.25 + 0.1); v *= 0.92   # white letter stays white
            r2, g2, b2 = colorsys.hsv_to_rgb(h, s, v); px[x, y] = (int(r2 * 255), int(g2 * 255), int(b2 * 255), a)
    cut = cut.resize((340, 340), Image.LANCZOS); cut.save(os.path.join(ROOT, "assets", "ui", "token.png"), optimize=True); print("token", cut.size)

def evil_gif():
    g = Image.open(os.path.join(ROOT, "assets", "ui", "title.gif")); box = (6, 8, 132, 91)
    frames, durs = [], []
    for i in range(g.n_frames):
        g.seek(i); frames.append(g.convert("RGBA").crop(box)); durs.append(g.info.get("duration", 50))
    pal = []
    for f in frames:                                                                  # back to palette frames with a transparent index
        p = f.convert("RGB").convert("P", palette=Image.ADAPTIVE, colors=255); mask = f.getchannel("A").point(lambda v: 255 if v < 128 else 0)
        p.paste(255, mask=mask); pal.append(p)
    pal[0].save(os.path.join(ROOT, "assets", "ui", "evil.gif"), save_all=True, append_images=pal[1:], duration=durs, loop=0, transparency=255, disposal=2)
    print("evil.gif", frames[0].size, len(frames), "frames")

def gate():
    """The locked boss gate: dark CC0 planks, iron bands and the red token emblem. Needs token.png, so it runs after token()."""
    planks = Image.open(os.path.join(ROOT, "assets", "textures", "barn", "old_planks_02.jpg")).convert("RGB").resize((128, 128), Image.LANCZOS)
    planks = Image.eval(planks, lambda v: int(v * 0.7)); d = ImageDraw.Draw(planks)
    for y in (14, 100): d.rectangle((0, y, 127, y + 12), fill=(28, 24, 24)); d.line((0, y, 127, y), fill=(90, 80, 80))
    for x in (10, 118):
        for y in (20, 106): d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(120, 110, 105))
    planks = planks.convert("RGBA"); planks.alpha_composite(Image.open(os.path.join(ROOT, "assets", "ui", "token.png")).convert("RGBA").resize((84, 84), Image.LANCZOS), (22, 22))
    planks.convert("RGB").save(os.path.join(ROOT, "assets", "sprites", "gate.png"), optimize=True); print("gate", planks.size)

def credits():
    log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
    who = {"author": "supplied by the user", "source": "supplied by the user in chat",
           "licence": "NOT CC0 - user-supplied; the token artwork is a commercial game's logo (joke use, recoloured), confirm before any wider release"}
    for k, t in {"tools/models/boss-horse.jpg": "Boss horse photo", "assets/sprites/boss.png": "Boss sprite, background removed",
                 "tools/models/pirate-token.webp": "Pirate token artwork", "assets/ui/token.png": "The Evil Token (pirate token recoloured red)",
                 "assets/ui/evil.gif": "The word EVIL cut from the animated title gif",
                 "assets/sprites/gate.png": "Boss gate: CC0 planks (Poly Haven old_planks_02) with the user-supplied token emblem"}.items(): log[k] = {"title": t, **who}
    json.dump(log, open(log_path, "w"), indent=1)
    import importlib.util
    spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
    ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()

if __name__ == "__main__":
    boss(); token(); gate(); evil_gif(); credits()
