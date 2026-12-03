"""Celsius can (user-supplied joke asset, tools/models/celsius.jpg) -> white background cut out -> assets/sprites/celsius.png.
Run: python tools/make_celsius.py"""
import json, os
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), "..")
im = Image.open(os.path.join(ROOT, "tools", "models", "celsius.jpg")).convert("RGB")
w, h = im.size
for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:   # flood the white backdrop from every corner (the can's own white stays)
    ImageDraw.floodfill(im, corner, (255, 0, 255), thresh=40)
rgba = im.convert("RGBA")
rgba.putdata([(0, 0, 0, 0) if p[:3] == (255, 0, 255) else p for p in rgba.getdata()])
rgba = rgba.crop(rgba.getchannel("A").getbbox())
rgba.save(os.path.join(ROOT, "assets", "sprites", "celsius.png"), optimize=True)

log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
for k, title in {"assets/sprites/celsius.png": "Celsius can, cut out by tools/make_celsius.py", "tools/models/celsius.jpg": "Celsius can photo"}.items():
    log[k] = {"title": title, "author": "supplied by the user", "licence": "NOT CC0 - user-supplied; the can is a commercial brand (joke use), confirm before any wider release",
              "source": "supplied by the user in chat"}
json.dump(log, open(log_path, "w"), indent=1)
import importlib.util
spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()
print("celsius", rgba.size)
