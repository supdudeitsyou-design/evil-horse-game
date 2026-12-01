"""Seat Ibiza photo -> the Totem of Undying pickup (assets/sprites/ibiza.png) and its UI icon. The outline is a hand-placed polygon.
Run: python tools/make_ibiza.py"""
import os
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), "..")
POLY = [(122, 432), (124, 372), (150, 322), (182, 290), (232, 268), (330, 260), (420, 262), (470, 272), (560, 308), (655, 350), (760, 374), (822, 410),
        (846, 446), (852, 492), (863, 545), (856, 578), (800, 612), (708, 650), (610, 664), (528, 668), (500, 684), (445, 690), (402, 676),
        (374, 628), (372, 566), (340, 566), (260, 540), (190, 500), (176, 520), (152, 532), (128, 505), (122, 470)]
def build():
    im = Image.open(os.path.join(ROOT, "tools", "models", "ibiza.jpg")).convert("RGB")
    ImageDraw.Draw(im).polygon([(767, 532), (843, 507), (847, 557), (769, 574)], fill=(226, 226, 222), outline=(60, 60, 60))   # blank the real number plate
    S = 4; m = Image.new("L", (im.width * S, im.height * S), 0)
    ImageDraw.Draw(m).polygon([(x * S, y * S) for x, y in POLY], fill=255)
    m = m.resize(im.size, Image.LANCZOS).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA"); out.putalpha(m); out = out.crop(m.getbbox())
    return out
if __name__ == "__main__":
    car = build()
    car.resize((256, round(256 * car.height / car.width)), Image.LANCZOS).save(os.path.join(ROOT, "assets", "sprites", "ibiza.png"), optimize=True)
    prev = Image.new("RGBA", car.size, (255, 0, 255, 255)); prev.alpha_composite(car); prev.convert("RGB").save(os.environ.get("PREVIEW", "preview.png"))
    import json, importlib.util   # credits: the photo, the sprite and the three sound files are all user-supplied
    log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
    who = {"author": "supplied by the user", "source": "supplied by the user in chat", "licence": "NOT CC0 - user-supplied; confirm rights before any wider release"}
    for k, t in {"tools/models/ibiza.jpg": "Seat Ibiza photo (cut-out)", "assets/sprites/ibiza.png": "Seat Ibiza, the Totem of Undying pickup and icon",
                 "assets/audio/ibiza.mp3": "Ibiza sound: picking up / using the totem", "assets/audio/gun.mp3": "Shotgun shot sound", "assets/audio/neigh.mp3": "Horse neigh sound"}.items(): log[k] = {"title": t, **who}
    json.dump(log, open(log_path, "w"), indent=1)
    spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
    ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()
