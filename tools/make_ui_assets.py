"""User-supplied photos -> game assets: gold frame (white inside and outside cut to transparent) and the 5W-30 oil can
(UI icon + the health pickup sprite). Run: python tools/make_ui_assets.py"""
import json, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), "..")
M = lambda n: os.path.join(ROOT, "tools", "models", n)

def frame():
    im = Image.open(M("frame-gold.jpg")).convert("RGB")
    near_white = ImageChops.darker(ImageChops.darker(*im.split()[:2]), im.split()[2]).point(lambda v: 255 if v > 232 else 0)
    flood = near_white.copy()
    ImageDraw.floodfill(flood, (2, 2), 128)                               # outside
    ImageDraw.floodfill(flood, (im.width // 2, im.height // 2), 100)      # the opening
    hole = flood.point(lambda v: 255 if v in (100, 128) else 0)
    alpha = hole.point(lambda v: 0 if v else 255).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert("RGBA"); out.putalpha(alpha)
    inner = flood.point(lambda v: 255 if v == 100 else 0).getbbox()        # opening, before cropping
    box = alpha.getbbox(); out = out.crop(box)
    ix, iy, ix2, iy2 = inner[0] - box[0], inner[1] - box[1], inner[2] - box[0], inner[3] - box[1]
    out.save(os.path.join(ROOT, "assets", "ui", "frame.png"), optimize=True)
    json.dump({"w": out.width, "h": out.height, "inner": [ix / out.width, iy / out.height, (ix2 - ix) / out.width, (iy2 - iy) / out.height]},
              open(os.path.join(ROOT, "assets", "ui", "frame.json"), "w"))
    print("frame", out.size, "opening", inner)

def oil():
    im = Image.open(M("oil-5w30.webp")).convert("RGBA"); im = im.crop(im.getchannel("A").getbbox())
    ui = im.resize((round(im.width * 320 / im.height), 320), Image.LANCZOS); ui.save(os.path.join(ROOT, "assets", "ui", "oil.png"), optimize=True)
    pick = im.resize((round(im.width * 56 / im.height), 56), Image.LANCZOS); pick.save(os.path.join(ROOT, "assets", "sprites", "health.png"), optimize=True)
    print("oil", ui.size, "pickup", pick.size)

def silhouette():
    """Black head-and-shoulders profile on a grey photo -> black shape on transparent (the Shift+A picture in the gold frame)."""
    g = Image.open(M("silhouette.jpg")).convert("L")
    alpha = g.point(lambda v: 255 if v <= 70 else (0 if v >= 130 else int((130 - v) * 255 / 60)))
    out = Image.new("RGBA", g.size, (0, 0, 0, 0)); out.putalpha(alpha)
    out = out.resize((round(out.width * 420 / out.height), 420), Image.LANCZOS)
    out.save(os.path.join(ROOT, "assets", "ui", "silhouette.png"), optimize=True); print("silhouette", out.size)

def credits():
    log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
    who = {"author": "supplied by the user", "source": "supplied by the user in chat",
           "licence": "NOT CC0 - user-supplied; confirm rights before any wider release"}
    for k, t in {"tools/models/frame-gold.jpg": "Ornate gold picture frame photo", "assets/ui/frame.png": "Gold frame, background cut out by tools/make_ui_assets.py",
                 "tools/models/oil-5w30.webp": "Redex 5W-30 oil can photo (cut-out)", "assets/ui/oil.png": "5W-30 oil can, crisp UI icon",
                 "assets/sprites/health.png": "5W-30 oil can, the health pickup",
                 "tools/models/silhouette.jpg": "Head silhouette photo", "assets/ui/silhouette.png": "Head silhouette (Shift+A in the gold frame)"}.items(): log[k] = {"title": t, **who}
    json.dump(log, open(log_path, "w"), indent=1)
    import importlib.util
    spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
    ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()

if __name__ == "__main__":
    frame(); oil(); silhouette(); credits()
