"""Fireball bottle (user-supplied joke asset, tools/models/fireball-bottle.webp) -> thrown-bottle spin strip + crisp UI icon.
Run: python tools/make_bottle.py"""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..")
src = Image.open(os.path.join(ROOT, "tools", "models", "fireball-bottle.webp")).convert("RGBA")
src = src.crop(src.getchannel("A").getbbox())                       # tight crop around the bottle
src.resize((round(src.width * 320 / src.height), 320), Image.LANCZOS).save(os.path.join(ROOT, "assets", "ui", "bottle.png"), optimize=True)

N, S = 8, 48                                                        # 8 spin frames, 48 px square, drawn chunky in the game like the horses
b = src.copy(); b.thumbnail((S - 2, S - 2), Image.LANCZOS)
strip = Image.new("RGBA", (N * S, S), (0, 0, 0, 0))
for i in range(N):
    cell = Image.new("RGBA", (S, S), (0, 0, 0, 0)); cell.paste(b, ((S - b.width) // 2, (S - b.height) // 2), b)
    strip.alpha_composite(cell.rotate(-360 * i / N, resample=Image.BICUBIC), (i * S, 0))
strip.save(os.path.join(ROOT, "assets", "sprites", "fireball.png"), optimize=True)

log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
for k in ("assets/sprites/fireball.png", "assets/ui/bottle.png", "assets/ui/title.gif", "tools/models/fireball-bottle.webp"):
    log[k] = {"title": {"assets/sprites/fireball.png": "Thrown Fireball bottle, 8-frame spin strip made by tools/make_bottle.py",
                        "assets/ui/bottle.png": "Fireball bottle, crisp UI icon",
                        "assets/ui/title.gif": "Animated flaming 'evil horse game' title",
                        "tools/models/fireball-bottle.webp": "Fireball whisky bottle photo (cut-out)"}[k],
              "author": "supplied by the user", "licence": "NOT CC0 - user-supplied; the bottle is a commercial brand (joke use), confirm before any wider release",
              "source": "supplied by the user in chat"}
json.dump(log, open(log_path, "w"), indent=1)
import importlib.util
spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()
print("bottle strip", strip.size)
